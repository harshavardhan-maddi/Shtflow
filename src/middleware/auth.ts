import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { employees, userSessions } from '../db/schema.ts';
import { getAdminAuth } from '../lib/firebase-admin.ts';
import { hashSessionToken, hashSecret } from '../server/crypto.ts';
import { ensureSeeded } from '../server/seed.ts';
import {
  getIstDateString,
  maskMobileNumber,
  SHUTDOWN_LOGIN_MESSAGE,
  type RoleSlug,
} from '../utils/workforce.ts';

export type EmployeeRecord = typeof employees.$inferSelect;

export interface AuthRequest extends Request {
  employee?: EmployeeRecord;
  authMode?: 'firebase' | 'session';
  rawSessionToken?: string;
}

export async function resolveOrLinkFirebaseEmployee(
  uid: string,
  email: string,
  displayName?: string,
): Promise<EmployeeRecord> {
  const normalizedEmail = email.toLowerCase();

  // Check by firebaseUid first
  const byUid = await db.select().from(employees).where(eq(employees.firebaseUid, uid)).limit(1);
  if (byUid[0]) return byUid[0];

  // Link to existing employee by email if seeded / pre-registered by admin
  const byEmail = await db
    .select()
    .from(employees)
    .where(eq(employees.email, normalizedEmail))
    .limit(1);
  if (byEmail[0]) {
    const updated = await db
      .update(employees)
      .set({ firebaseUid: uid, updatedAt: new Date() })
      .where(eq(employees.id, byEmail[0].id))
      .returning();
    return updated[0];
  }

  // Provision new employee safely with upsert on firebaseUid
  const suffix = String(Math.floor(2000 + Math.random() * 7999));
  const { hash, salt } = hashSecret(`900000${suffix}`);
  const inserted = await db
    .insert(employees)
    .values({
      firebaseUid: uid,
      employeeId: `SHT-${suffix}`,
      fullName: displayName || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      mobileHash: hash,
      mobileSalt: salt,
      mobileMasked: maskMobileNumber(`900000${suffix}`),
      designation: 'Workspace Member',
      department: 'Operations',
      roleSlug: 'staff',
      dateOfJoining: getIstDateString(),
      status: 'Active',
      consentAccepted: false,
    })
    .onConflictDoUpdate({
      target: employees.firebaseUid,
      set: { email: normalizedEmail, updatedAt: new Date() },
    })
    .returning();

  return inserted[0];
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    await ensureSeeded();

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing authentication token.' });
    }

    // 1. Try server-issued staff/workspace session token first
    const tokenHash = hashSessionToken(token);
    const sessionRows = await db
      .select({
        session: userSessions,
        employee: employees,
      })
      .from(userSessions)
      .innerJoin(employees, eq(userSessions.employeeId, employees.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (sessionRows[0]) {
      if (sessionRows[0].employee.status === 'Shutdown') {
        return res.status(403).json({ error: SHUTDOWN_LOGIN_MESSAGE });
      }
      if (sessionRows[0].employee.status === 'Inactive') {
        return res.status(403).json({ error: 'Account is deactivated. Contact Sakith Harvan Technologies HR.' });
      }
      req.employee = sessionRows[0].employee;
      req.authMode = 'session';
      req.rawSessionToken = token;
      return next();
    }

    // 2. Fallback to Firebase ID Token verification
    try {
      const decoded = await getAdminAuth().verifyIdToken(token);
      if (!decoded.email) {
        return res.status(401).json({ error: 'Verified Google account must include an email address.' });
      }
      const emp = await resolveOrLinkFirebaseEmployee(decoded.uid, decoded.email, decoded.name);
      if (emp.status === 'Shutdown') {
        return res.status(403).json({ error: SHUTDOWN_LOGIN_MESSAGE });
      }
      if (emp.status === 'Inactive') {
        return res.status(403).json({ error: 'Account is deactivated. Contact HR.' });
      }
      req.employee = emp;
      req.authMode = 'firebase';
      return next();
    } catch {
      return res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
    }
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({ error: 'Authentication check failed. Please try again.' });
  }
}

export function requireRoles(...allowed: RoleSlug[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.employee?.roleSlug as RoleSlug | undefined;
    if (!role || !allowed.includes(role)) {
      return res.status(403).json({
        error: 'Access denied. You do not have permission for this operation.',
      });
    }
    return next();
  };
}
