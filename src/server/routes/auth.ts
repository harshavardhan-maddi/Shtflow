import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  consentRecords,
  employees,
  organisationSettings,
  otpChallenges,
  roles,
  teams,
  userSessions,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { normalizeMobile, resolveLoginChannel, SHUTDOWN_LOGIN_MESSAGE } from '../../utils/workforce.ts';
import {
  checkRateLimit,
  generateNumericOtp,
  generateSessionToken,
  hashSecret,
  hashSessionToken,
  verifySecret,
} from '../crypto.ts';
import { stripSensitiveEmployee, writeAuditLog } from '../helpers.ts';
import { ensureSeeded } from '../seed.ts';

const router = Router();

function verifyPasswordCredential(
  rawPassword: string,
  emp: { employeeId: string; mobileHash: string; mobileSalt: string },
): boolean {
  // Optional server-side environment override for Main Super Admin password
  const envAdminId = (process.env.MAIN_ADMIN_USER_ID || 'SASHT').trim().toUpperCase();
  const envAdminPassword = (process.env.MAIN_ADMIN_PASSWORD || '').trim();
  if (envAdminPassword && emp.employeeId.toUpperCase() === envAdminId) {
    const a = Buffer.from(rawPassword, 'utf8');
    const b = Buffer.from(envAdminPassword, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }

  // Exact salted scrypt match (supports alphanumeric admin passwords and exact phone numbers)
  if (verifySecret(rawPassword, emp.mobileHash, emp.mobileSalt)) {
    return true;
  }

  // Normalized 10-digit phone number match for staff members
  const normalized = normalizeMobile(rawPassword);
  if (normalized.length >= 10 && normalized !== rawPassword) {
    return verifySecret(normalized, emp.mobileHash, emp.mobileSalt);
  }

  return false;
}

// Public organisation metadata for login & consent screen
router.get('/public-config', async (_req, res) => {
  try {
    await ensureSeeded();
    const [settings] = await db.select().from(organisationSettings).limit(1);
    return res.json({
      orgName: settings?.orgName ?? 'Sakith Harvan Technologies',
      productName: settings?.productName ?? 'SHT Flow',
      tagline: settings?.tagline ?? 'One Workspace. Every Task. One Team.',
      timezone: settings?.timezone ?? 'Asia/Kolkata',
      policyVersion: settings?.policyVersion ?? '2026.1',
    });
  } catch (error) {
    console.error('Public config error:', error);
    return res.status(500).json({ error: 'Unable to load organisation configuration.' });
  }
});

// Unified Single-Way Login for Admin & Staff (User ID / Employee ID + Password / Registered Phone Number)
router.post('/login', async (req, res) => {
  try {
    await ensureSeeded();
    const rawEmpId = String(req.body?.employeeId ?? req.body?.userId ?? '').trim().toUpperCase();
    const rawPassword = String(req.body?.password ?? req.body?.mobile ?? '').trim();

    if (!rawEmpId || !rawPassword) {
      return res.status(400).json({
        error: 'Please enter your User ID / Employee ID and Password.',
      });
    }

    const limitKey = `login:${req.ip}:${rawEmpId}`;
    if (!checkRateLimit(limitKey, 15, 5 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.employeeId, rawEmpId)).limit(1);
    if (!emp || !verifyPasswordCredential(rawPassword, emp)) {
      return res.status(401).json({
        error: 'Invalid User ID or Password. Please check your credentials and try again.',
      });
    }

    if (emp.status === 'Shutdown') {
      return res.status(403).json({ error: SHUTDOWN_LOGIN_MESSAGE });
    }

    if (emp.status === 'Inactive') {
      return res.status(403).json({ error: 'Your account is deactivated. Please contact administration.' });
    }

    const channel = resolveLoginChannel(emp.roleSlug);
    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
    await db.insert(userSessions).values({
      tokenHash,
      employeeId: emp.id,
      channel,
      expiresAt,
    });

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'UNIFIED_LOGIN',
      entityType: 'session',
      entityId: emp.employeeId,
      details: { channel },
    });

    return res.json({
      token: rawToken,
      channel,
      expiresAt: expiresAt.toISOString(),
      employee: stripSensitiveEmployee(emp),
      requiresConsent: !emp.consentAccepted,
    });
  } catch (error) {
    console.error('Unified login failed:', error);
    return res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

// Legacy OTP endpoint kept with shutdown check for backwards compatibility
router.post('/request-otp', async (req, res) => {
  try {
    await ensureSeeded();
    const rawEmpId = String(req.body?.employeeId ?? '').trim().toUpperCase();
    const rawMobile = normalizeMobile(String(req.body?.mobile ?? ''));

    if (!rawEmpId || rawMobile.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid Employee ID and 10-digit registered mobile number.' });
    }

    const limitKey = `otp:${req.ip}:${rawEmpId}`;
    if (!checkRateLimit(limitKey, 6, 5 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many OTP requests. Please wait a few minutes and try again.' });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.employeeId, rawEmpId)).limit(1);
    if (!emp || !verifySecret(rawMobile, emp.mobileHash, emp.mobileSalt)) {
      return res.status(401).json({
        error: 'Employee ID and registered mobile number do not match our records.',
      });
    }

    if (emp.status === 'Shutdown') {
      return res.status(403).json({ error: SHUTDOWN_LOGIN_MESSAGE });
    }

    if (emp.status === 'Inactive') {
      return res.status(403).json({ error: 'Your account is deactivated. Please contact HR.' });
    }

    const otpCode = generateNumericOtp();
    const { hash, salt } = hashSecret(otpCode);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const [challenge] = await db
      .insert(otpChallenges)
      .values({
        employeeId: emp.id,
        codeHash: hash,
        codeSalt: salt,
        expiresAt,
      })
      .returning();

    return res.json({
      challengeId: challenge.id,
      employeeId: emp.employeeId,
      mobileMasked: emp.mobileMasked,
      expiresInSeconds: 300,
      // Preview OTP delivery code (replaces external SMS gateway in preview)
      previewOtpCode: otpCode,
    });
  } catch (error) {
    console.error('Request OTP failed:', error);
    return res.status(500).json({ error: 'Failed to generate OTP. Please try again.' });
  }
});

// Staff Login Step 2: Verify OTP & create server-backed session token
router.post('/verify-otp', async (req, res) => {
  try {
    await ensureSeeded();
    const challengeId = Number(req.body?.challengeId);
    const otpCode = String(req.body?.otpCode ?? '').trim();
    const channel = req.body?.channel === 'web' ? 'web' : 'mobile';

    if (!Number.isInteger(challengeId) || !/^\d{6}$/.test(otpCode)) {
      return res.status(400).json({ error: 'Enter the 6-digit verification code.' });
    }

    const [challenge] = await db
      .select()
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.id, challengeId),
          isNull(otpChallenges.usedAt),
          gt(otpChallenges.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!challenge) {
      return res.status(401).json({ error: 'OTP has expired or is invalid. Please request a new code.' });
    }

    if (challenge.attempts >= 5) {
      return res.status(429).json({ error: 'Maximum verification attempts exceeded. Request a new OTP.' });
    }

    const isValid = verifySecret(otpCode, challenge.codeHash, challenge.codeSalt);
    if (!isValid) {
      await db
        .update(otpChallenges)
        .set({ attempts: challenge.attempts + 1 })
        .where(eq(otpChallenges.id, challenge.id));
      return res.status(401).json({ error: 'Incorrect verification code. Please check and try again.' });
    }

    await db.update(otpChallenges).set({ usedAt: new Date() }).where(eq(otpChallenges.id, challenge.id));

    const [emp] = await db.select().from(employees).where(eq(employees.id, challenge.employeeId)).limit(1);
    if (!emp || emp.status === 'Inactive') {
      return res.status(403).json({ error: 'Account unavailable.' });
    }

    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12h session
    await db.insert(userSessions).values({
      tokenHash,
      employeeId: emp.id,
      channel,
      expiresAt,
    });

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'STAFF_OTP_LOGIN',
      entityType: 'session',
      entityId: emp.employeeId,
      details: { channel },
    });

    return res.json({
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      employee: stripSensitiveEmployee(emp),
      requiresConsent: !emp.consentAccepted,
    });
  } catch (error) {
    console.error('Verify OTP failed:', error);
    return res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
});

// Current authenticated session & profile context
router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const [team] = emp.teamId
      ? await db.select().from(teams).where(eq(teams.id, emp.teamId)).limit(1)
      : [null];
    const [leader] = emp.teamLeaderId
      ? await db
          .select({ id: employees.id, fullName: employees.fullName, employeeId: employees.employeeId, designation: employees.designation })
          .from(employees)
          .where(eq(employees.id, emp.teamLeaderId))
          .limit(1)
      : [null];
    const [roleRow] = await db.select().from(roles).where(eq(roles.slug, emp.roleSlug)).limit(1);
    const [settings] = await db.select().from(organisationSettings).limit(1);
    const consents = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.employeeId, emp.id))
      .orderBy(desc(consentRecords.recordedAt));

    // Latest state per consent category
    const consentState: Record<string, { accepted: boolean; policyVersion: string; recordedAt: Date }> = {};
    for (const c of consents) {
      if (!consentState[c.consentCategory]) {
        consentState[c.consentCategory] = {
          accepted: c.accepted,
          policyVersion: c.policyVersion,
          recordedAt: c.recordedAt,
        };
      }
    }

    return res.json({
      employee: stripSensitiveEmployee(emp),
      team,
      teamLeader: leader,
      permissions: roleRow ? JSON.parse(roleRow.permissionsJson) : [],
      settings,
      consents: consentState,
      requiresConsent: !emp.consentAccepted,
    });
  } catch (error) {
    console.error('Get /me failed:', error);
    return res.status(500).json({ error: 'Failed to load profile information.' });
  }
});

// Save or update user consent (Terms, Privacy, Necessary/Optional Cookies)
router.post('/consent', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const acceptTerms = Boolean(req.body?.acceptTerms);
    const acceptPrivacy = Boolean(req.body?.acceptPrivacy);
    const analyticsCookies = Boolean(req.body?.analyticsCookies);
    const marketingCookies = Boolean(req.body?.marketingCookies);

    if (!acceptTerms || !acceptPrivacy) {
      return res.status(400).json({
        error: 'You must accept both Terms & Conditions and the Privacy Policy to continue.',
      });
    }

    const [settings] = await db.select().from(organisationSettings).limit(1);
    const version = settings?.policyVersion ?? '2026.1';

    await db.insert(consentRecords).values([
      { employeeId: emp.id, policyVersion: version, consentCategory: 'terms_and_conditions', accepted: true },
      { employeeId: emp.id, policyVersion: version, consentCategory: 'privacy_policy', accepted: true },
      { employeeId: emp.id, policyVersion: version, consentCategory: 'necessary_cookies', accepted: true },
      { employeeId: emp.id, policyVersion: version, consentCategory: 'analytics_cookies', accepted: analyticsCookies },
      { employeeId: emp.id, policyVersion: version, consentCategory: 'marketing_cookies', accepted: marketingCookies },
    ]);

    const [updated] = await db
      .update(employees)
      .set({
        consentAccepted: true,
        consentVersion: version,
        consentAcceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(employees.id, emp.id))
      .returning();

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'CONSENT_RECORDED',
      entityType: 'consent',
      entityId: emp.employeeId,
      details: { version, analyticsCookies, marketingCookies },
    });

    return res.json({
      employee: stripSensitiveEmployee(updated),
      policyVersion: version,
    });
  } catch (error) {
    console.error('Save consent error:', error);
    return res.status(500).json({ error: 'Failed to save consent preferences.' });
  }
});

// Change own password (requires the old password). Signs out the user's other sessions.
router.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const currentPassword = String(req.body?.currentPassword ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '').trim();

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Enter your old password and a new password.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from the old password.' });
    }

    if (!checkRateLimit(`change-password:${emp.id}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }

    if (!verifyPasswordCredential(currentPassword, emp)) {
      return res.status(401).json({ error: 'Old password is incorrect.' });
    }

    const { hash, salt } = hashSecret(newPassword);
    await db
      .update(employees)
      .set({ mobileHash: hash, mobileSalt: salt, updatedAt: new Date() })
      .where(eq(employees.id, emp.id));

    // Sign out every other device; keep the current session alive
    const currentTokenHash = req.rawSessionToken ? hashSessionToken(req.rawSessionToken) : null;
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(
        currentTokenHash
          ? and(eq(userSessions.employeeId, emp.id), isNull(userSessions.revokedAt), ne(userSessions.tokenHash, currentTokenHash))
          : and(eq(userSessions.employeeId, emp.id), isNull(userSessions.revokedAt)),
      );

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'PASSWORD_CHANGED',
      entityType: 'employee',
      entityId: emp.employeeId,
    });

    return res.json({ ok: true });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({ error: 'Failed to change password. Please try again.' });
  }
});

// Logout & revoke session
router.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.rawSessionToken) {
      const tokenHash = hashSessionToken(req.rawSessionToken);
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(eq(userSessions.tokenHash, tokenHash));
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

export default router;
