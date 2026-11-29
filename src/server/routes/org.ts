import { Router } from 'express';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  announcements,
  attendanceSessions,
  auditLogs,
  employees,
  holidays,
  notifications,
  organisationSettings,
  roles,
  teamMembers,
  teams,
  userSessions,
} from '../../db/schema.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../../middleware/auth.ts';
import {
  getIstDateString,
  isWorkforceCandidate,
  maskMobileNumber,
  normalizeMobile,
  parseCsvEmployees,
} from '../../utils/workforce.ts';
import { hashSecret } from '../crypto.ts';
import { getLedTeamIds, pushNotification, stripSensitiveEmployee, writeAuditLog, type SafeEmployee } from '../helpers.ts';
import { realtimeHub } from '../realtime.ts';

const router = Router();

// ==================== EMPLOYEES ====================

router.get('/employees', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const department = String(req.query.department ?? '').trim();
    const roleFilter = String(req.query.role ?? '').trim();
    const teamIdFilter = req.query.teamId ? Number(req.query.teamId) : null;

    let rows = (await db.select().from(employees).orderBy(employees.employeeId)).filter((e) =>
      isWorkforceCandidate(e),
    );

    // Server-side RBAC visibility scoping
    if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      const allowedTeamIds = new Set([...ledIds, ...(actor.teamId ? [actor.teamId] : [])]);
      rows = rows.filter((e) => e.id === actor.id || (e.teamId !== null && allowedTeamIds.has(e.teamId)));
    } else if (actor.roleSlug === 'staff') {
      // Staff can only view own profile and basic team roster
      rows = rows.filter((e) => e.id === actor.id || (actor.teamId !== null && e.teamId === actor.teamId));
    }

    if (department) rows = rows.filter((e) => e.department === department);
    if (roleFilter) rows = rows.filter((e) => e.roleSlug === roleFilter);
    if (teamIdFilter) rows = rows.filter((e) => e.teamId === teamIdFilter);
    if (search) {
      rows = rows.filter(
        (e) =>
          e.fullName.toLowerCase().includes(search) ||
          e.employeeId.toLowerCase().includes(search) ||
          e.email.toLowerCase().includes(search) ||
          e.designation.toLowerCase().includes(search),
      );
    }

    const isAdmin = actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr';
    const allTeams = await db.select().from(teams);
    const teamMap = new Map(allTeams.map((t) => [t.id, t.name]));

    const result = rows.map((e) => ({
      ...stripSensitiveEmployee(e, isAdmin || e.id === actor.id),
      teamName: e.teamId ? teamMap.get(e.teamId) ?? 'Unassigned' : 'Unassigned',
    }));

    return res.json({ employees: result, total: result.length });
  } catch (error) {
    console.error('List employees error:', error);
    return res.status(500).json({ error: 'Failed to load employee directory.' });
  }
});

router.post('/employees', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const body = req.body ?? {};
    const fullName = String(body.fullName ?? '').trim();
    const employeeId = String(body.employeeId ?? '').trim().toUpperCase();
    const email = String(body.email ?? '').trim().toLowerCase();
    const mobile = normalizeMobile(String(body.mobile ?? ''));
    const designation = String(body.designation ?? '').trim();
    const department = String(body.department ?? '').trim();
    const roleSlug = String(body.roleSlug ?? 'staff').trim();

    if (!fullName || !employeeId || !email || mobile.length < 10 || !designation || !department) {
      return res.status(400).json({
        error: 'Full name, unique Employee ID, email, 10-digit mobile number, designation, and department are required.',
      });
    }

    if (roleSlug === 'super_admin' && actor.roleSlug !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can create Super Admin accounts.' });
    }

    const existing = await db.select().from(employees).where(eq(employees.employeeId, employeeId)).limit(1);
    if (existing[0]) {
      return res.status(409).json({ error: `Employee ID ${employeeId} already exists.` });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.slug, roleSlug)).limit(1);
    const { hash, salt } = hashSecret(mobile);
    const teamId = body.teamId ? Number(body.teamId) : null;
    const teamLeaderId = body.teamLeaderId ? Number(body.teamLeaderId) : null;

    const [created] = await db
      .insert(employees)
      .values({
        employeeId,
        fullName,
        email,
        mobileHash: hash,
        mobileSalt: salt,
        mobileMasked: maskMobileNumber(mobile),
        avatarUrl: String(body.avatarUrl ?? ''),
        designation,
        department,
        roleId: roleRow?.id ?? null,
        roleSlug,
        teamId,
        teamLeaderId,
        dateOfJoining: String(body.dateOfJoining ?? getIstDateString()),
        employmentType: String(body.employmentType ?? 'Full-Time'),
        dailyWorkingHours: Number(body.dailyWorkingHours ?? 8),
        weeklyWorkingDays: Number(body.weeklyWorkingDays ?? 5),
        shiftStartTime: String(body.shiftStartTime ?? '09:30'),
        shiftEndTime: String(body.shiftEndTime ?? '18:30'),
        breakDurationMinutes: Number(body.breakDurationMinutes ?? 60),
        status: String(body.status ?? 'Active'),
        mobileAccessEnabled: body.mobileAccessEnabled !== false,
        consentAccepted: false,
      })
      .returning();

    if (teamId) {
      await db
        .insert(teamMembers)
        .values({
          teamId,
          employeeId: created.id,
          roleInTeam: roleSlug === 'team_leader' ? 'Leader' : 'Member',
        })
        .onConflictDoNothing();
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'EMPLOYEE_CREATED',
      entityType: 'employee',
      entityId: created.employeeId,
      details: { fullName, department, roleSlug },
    });

    if (teamLeaderId) {
      await pushNotification({
        recipientEmployeeId: teamLeaderId,
        title: 'New Team Member Added',
        message: `${fullName} (${employeeId}) joined your team as ${designation}.`,
        category: 'announcement',
        relatedEntityType: 'employee',
        relatedEntityId: created.id,
      });
    }

    realtimeHub.broadcast('employee:updated', { entityId: created.id });
    return res.status(201).json({ employee: stripSensitiveEmployee(created) });
  } catch (error: unknown) {
    console.error('Create employee error:', error);
    const msg = error instanceof Error && error.message.includes('unique')
      ? 'Employee ID or email already exists.'
      : 'Failed to create employee.';
    return res.status(400).json({ error: msg });
  }
});

router.post('/employees/bulk-import', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const csvText = String(req.body?.csv ?? '');
    const parsed = parseCsvEmployees(csvText);

    if (parsed.rows.length === 0) {
      return res.status(400).json({ error: parsed.errors[0] || 'No valid employee rows found in CSV.', errors: parsed.errors });
    }

    const allRoles = await db.select().from(roles);
    const roleMap = new Map(allRoles.map((r) => [r.slug, r.id]));
    const imported: SafeEmployee[] = [];
    const errors = [...parsed.errors];

    for (const row of parsed.rows) {
      try {
        const { hash, salt } = hashSecret(row.mobile);
        const [created] = await db
          .insert(employees)
          .values({
            employeeId: row.employeeId,
            fullName: row.fullName,
            email: row.email,
            mobileHash: hash,
            mobileSalt: salt,
            mobileMasked: maskMobileNumber(row.mobile),
            designation: row.designation,
            department: row.department,
            roleId: roleMap.get(row.roleSlug) ?? null,
            roleSlug: row.roleSlug,
            dateOfJoining: getIstDateString(),
            shiftStartTime: row.shiftStartTime,
            shiftEndTime: row.shiftEndTime,
            status: 'Active',
            consentAccepted: false,
          })
          .returning();
        imported.push(stripSensitiveEmployee(created));
      } catch {
        errors.push(`Skipped ${row.employeeId} (${row.email}): duplicate Employee ID or email.`);
      }
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'EMPLOYEE_BULK_IMPORT',
      entityType: 'employee',
      details: { importedCount: imported.length, errorCount: errors.length },
    });

    realtimeHub.broadcast('employee:updated');
    return res.status(201).json({ importedCount: imported.length, employees: imported, errors });
  } catch (error) {
    console.error('Bulk import error:', error);
    return res.status(500).json({ error: 'Bulk CSV import failed.' });
  }
});

router.patch('/employees/:id', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const targetId = Number(req.params.id);
    const body = req.body ?? {};

    const [existing] = await db.select().from(employees).where(eq(employees.id, targetId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Employee not found.' });

    const primaryAdminId = (process.env.MAIN_ADMIN_USER_ID || 'SASHT').trim().toUpperCase();
    const isPrimaryAdmin = existing.employeeId.toUpperCase() === primaryAdminId;

    if (existing.roleSlug === 'super_admin' && actor.roleSlug !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can modify a Super Admin account.' });
    }

    if (isPrimaryAdmin) {
      if (body.status !== undefined && String(body.status) !== 'Active') {
        return res.status(400).json({ error: 'The primary Super Admin account must remain Active.' });
      }
      if (body.roleSlug !== undefined && String(body.roleSlug) !== 'super_admin') {
        return res.status(400).json({ error: 'The primary Super Admin role cannot be downgraded.' });
      }
    }

    const updates: Partial<typeof employees.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.fullName !== undefined) updates.fullName = String(body.fullName).trim();
    if (body.designation !== undefined) updates.designation = String(body.designation).trim();
    if (body.department !== undefined) updates.department = String(body.department).trim();
    if (body.status !== undefined) updates.status = String(body.status);
    if (body.teamId !== undefined) updates.teamId = body.teamId ? Number(body.teamId) : null;
    if (body.teamLeaderId !== undefined) updates.teamLeaderId = body.teamLeaderId ? Number(body.teamLeaderId) : null;
    if (body.shiftStartTime !== undefined) updates.shiftStartTime = String(body.shiftStartTime);
    if (body.shiftEndTime !== undefined) updates.shiftEndTime = String(body.shiftEndTime);
    if (body.dailyWorkingHours !== undefined) updates.dailyWorkingHours = Number(body.dailyWorkingHours);
    if (body.breakDurationMinutes !== undefined) updates.breakDurationMinutes = Number(body.breakDurationMinutes);
    if (body.roleSlug !== undefined) {
      if (body.roleSlug === 'super_admin' && actor.roleSlug !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin can assign Super Admin role.' });
      }
      updates.roleSlug = String(body.roleSlug);
      const [r] = await db.select().from(roles).where(eq(roles.slug, updates.roleSlug)).limit(1);
      if (r) updates.roleId = r.id;
    }
    if (!isPrimaryAdmin && body.mobile && normalizeMobile(String(body.mobile)).length >= 10) {
      const clean = normalizeMobile(String(body.mobile));
      const { hash, salt } = hashSecret(clean);
      updates.mobileHash = hash;
      updates.mobileSalt = salt;
      updates.mobileMasked = maskMobileNumber(clean);
    }

    const [updated] = await db
      .update(employees)
      .set(updates)
      .where(eq(employees.id, targetId))
      .returning();

    if (body.resetLoginAccess) {
      await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.employeeId, targetId), isNull(userSessions.revokedAt)));
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: body.resetLoginAccess ? 'EMPLOYEE_ACCESS_RESET' : 'EMPLOYEE_UPDATED',
      entityType: 'employee',
      entityId: updated.employeeId,
      details: { status: updated.status, roleSlug: updated.roleSlug },
    });

    realtimeHub.broadcast('employee:updated', { entityId: updated.id });
    return res.json({ employee: stripSensitiveEmployee(updated) });
  } catch (error) {
    console.error('Update employee error:', error);
    return res.status(500).json({ error: 'Failed to update employee record.' });
  }
});

// Mark one or more selected staff members as Staff Shutdown (moves to Past Members & blocks login)
router.post('/employees/shutdown', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const rawIds: unknown[] = Array.isArray(req.body?.employeeIds) ? req.body.employeeIds : [];
    const employeeIds = rawIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
    const reason = String(req.body?.reason ?? '').trim() || 'Role completed in organization';
    const shutdownDate = String(req.body?.shutdownDate ?? '').trim() || getIstDateString();

    if (employeeIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one staff member to mark as shutdown.' });
    }

    if (employeeIds.includes(actor.id)) {
      return res.status(400).json({ error: 'You cannot mark your own active account as shutdown.' });
    }

    const targets = await db.select().from(employees).where(inArray(employees.id, employeeIds));
    if (targets.length === 0) {
      return res.status(404).json({ error: 'Selected staff member(s) not found.' });
    }

    const allSuperAdmins = await db
      .select()
      .from(employees)
      .where(and(eq(employees.roleSlug, 'super_admin'), eq(employees.status, 'Active')));
    const shutdownSet = new Set(employeeIds);
    const remainingSuperAdmins = allSuperAdmins.filter((sa) => !shutdownSet.has(sa.id));
    if (targets.some((t) => t.roleSlug === 'super_admin')) {
      if (actor.roleSlug !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin can shut down a Super Admin account.' });
      }
      if (remainingSuperAdmins.length === 0) {
        return res.status(400).json({ error: 'Cannot shut down the last remaining Super Admin account.' });
      }
    }

    const now = new Date();
    const updatedList: SafeEmployee[] = [];

    for (const emp of targets) {
      let history: Array<Record<string, unknown>> = [];
      try {
        const parsed = JSON.parse(emp.lifecycleHistoryJson || '[]');
        if (Array.isArray(parsed)) history = parsed;
      } catch {
        history = [];
      }

      history.unshift({
        type: 'shutdown',
        date: shutdownDate,
        reason,
        roleSlug: emp.roleSlug,
        designation: emp.designation,
        department: emp.department,
        actorName: actor.fullName,
        recordedAt: now.toISOString(),
      });

      const [updated] = await db
        .update(employees)
        .set({
          status: 'Shutdown',
          previousRoleSlug: emp.roleSlug,
          previousDesignation: emp.designation,
          shutdownAt: now,
          shutdownDate,
          shutdownReason: reason,
          lifecycleHistoryJson: JSON.stringify(history),
          updatedAt: now,
        })
        .where(eq(employees.id, emp.id))
        .returning();

      // Immediately revoke all active sessions & close active punch sessions
      await db
        .update(userSessions)
        .set({ revokedAt: now })
        .where(and(eq(userSessions.employeeId, emp.id), isNull(userSessions.revokedAt)));
      await db
        .update(attendanceSessions)
        .set({ isActive: false, punchOutAt: now })
        .where(and(eq(attendanceSessions.employeeId, emp.id), eq(attendanceSessions.isActive, true)));

      if (updated) {
        updatedList.push(stripSensitiveEmployee(updated));
        await writeAuditLog({
          actorEmployeeId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.roleSlug,
          action: 'EMPLOYEE_SHUTDOWN',
          entityType: 'employee',
          entityId: updated.employeeId,
          details: { shutdownDate, reason, previousRoleSlug: emp.roleSlug },
        });
      }
    }

    realtimeHub.broadcast('employee:updated');
    return res.json({
      shutdownCount: updatedList.length,
      employees: updatedList,
    });
  } catch (error) {
    console.error('Staff shutdown error:', error);
    return res.status(500).json({ error: 'Failed to mark selected staff as shutdown.' });
  }
});

// Retrieve a Shutdown / Past Member back to Current Members (restoring past role or assigning new role & details)
router.post('/employees/:id/retrieve', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const targetId = Number(req.params.id);
    const body = req.body ?? {};

    const [existing] = await db.select().from(employees).where(eq(employees.id, targetId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Past staff record not found.' });
    }
    if (existing.status !== 'Shutdown' && existing.status !== 'Inactive') {
      return res.status(400).json({ error: 'This member is already in Current Members.' });
    }

    const retrievalMode = body.retrievalMode === 'new_role' ? 'new_role' : 'past_role';
    const retrievedDate = String(body.retrievedDate ?? '').trim() || getIstDateString();
    const retrievedReason = String(body.retrievedReason ?? '').trim();

    if (!retrievedReason) {
      return res.status(400).json({ error: 'Please provide a reason for retrieving this staff member.' });
    }

    const nextRoleSlug =
      retrievalMode === 'new_role'
        ? String(body.roleSlug ?? existing.roleSlug).trim()
        : String(existing.previousRoleSlug || existing.roleSlug).trim();

    if (nextRoleSlug === 'super_admin' && actor.roleSlug !== 'super_admin') {
      return res.status(403).json({ error: 'Only Super Admin can assign the Super Admin role.' });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.slug, nextRoleSlug)).limit(1);
    const nextDesignation =
      retrievalMode === 'new_role'
        ? String(body.designation ?? existing.designation).trim() || existing.designation
        : String(body.designation ?? existing.previousDesignation ?? existing.designation).trim() || existing.designation;
    const nextDepartment = String(body.department ?? existing.department).trim() || existing.department;
    const nextFullName = String(body.fullName ?? existing.fullName).trim() || existing.fullName;
    const nextEmail = String(body.email ?? existing.email).trim().toLowerCase() || existing.email;
    const nextTeamId =
      body.teamId !== undefined ? (body.teamId ? Number(body.teamId) : null) : existing.teamId;
    const nextEmploymentType = String(body.employmentType ?? existing.employmentType).trim() || existing.employmentType;
    const nextShiftStart = String(body.shiftStartTime ?? existing.shiftStartTime).trim() || existing.shiftStartTime;
    const nextShiftEnd = String(body.shiftEndTime ?? existing.shiftEndTime).trim() || existing.shiftEndTime;
    const nextDailyHours = Number(body.dailyWorkingHours ?? existing.dailyWorkingHours) || existing.dailyWorkingHours;

    const now = new Date();
    let history: Array<Record<string, unknown>> = [];
    try {
      const parsed = JSON.parse(existing.lifecycleHistoryJson || '[]');
      if (Array.isArray(parsed)) history = parsed;
    } catch {
      history = [];
    }

    history.unshift({
      type: 'retrieved',
      date: retrievedDate,
      reason: retrievedReason,
      retrievalMode,
      roleSlug: nextRoleSlug,
      designation: nextDesignation,
      department: nextDepartment,
      actorName: actor.fullName,
      recordedAt: now.toISOString(),
    });

    const updates: Partial<typeof employees.$inferInsert> = {
      status: 'Active',
      fullName: nextFullName,
      email: nextEmail,
      roleSlug: nextRoleSlug,
      roleId: roleRow?.id ?? existing.roleId,
      designation: nextDesignation,
      department: nextDepartment,
      teamId: nextTeamId,
      employmentType: nextEmploymentType,
      shiftStartTime: nextShiftStart,
      shiftEndTime: nextShiftEnd,
      dailyWorkingHours: nextDailyHours,
      retrievedAt: now,
      retrievedDate,
      retrievedReason,
      retrievalMode,
      lifecycleHistoryJson: JSON.stringify(history),
      updatedAt: now,
    };

    if (body.mobile && normalizeMobile(String(body.mobile)).length >= 10) {
      const norm = normalizeMobile(String(body.mobile));
      const { hash, salt } = hashSecret(norm);
      updates.mobileHash = hash;
      updates.mobileSalt = salt;
      updates.mobileMasked = maskMobileNumber(norm);
    }

    const [updated] = await db
      .update(employees)
      .set(updates)
      .where(eq(employees.id, targetId))
      .returning();

    if (nextTeamId) {
      await db
        .insert(teamMembers)
        .values({
          teamId: nextTeamId,
          employeeId: targetId,
          roleInTeam: nextRoleSlug === 'team_leader' ? 'Leader' : 'Member',
        })
        .onConflictDoNothing();
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'EMPLOYEE_RETRIEVED',
      entityType: 'employee',
      entityId: updated.employeeId,
      details: { retrievalMode, retrievedDate, retrievedReason, roleSlug: nextRoleSlug, designation: nextDesignation },
    });

    realtimeHub.broadcast('employee:updated', { entityId: updated.id });
    return res.json({ employee: stripSensitiveEmployee(updated) });
  } catch (error) {
    console.error('Retrieve past employee error:', error);
    return res.status(500).json({ error: 'Failed to retrieve staff member.' });
  }
});

// ==================== ROLES & PERMISSIONS ====================

router.get('/roles', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(roles).orderBy(roles.id);
    return res.json({
      roles: rows.map((r) => ({
        ...r,
        permissions: JSON.parse(r.permissionsJson),
      })),
    });
  } catch (error) {
    console.error('List roles error:', error);
    return res.status(500).json({ error: 'Failed to load roles.' });
  }
});

router.patch('/roles/:id', requireAuth, requireRoles('super_admin'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const roleId = Number(req.params.id);
    const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : null;
    if (!permissions) return res.status(400).json({ error: 'Permissions list is required.' });

    const [updated] = await db
      .update(roles)
      .set({
        permissionsJson: JSON.stringify(permissions),
        description: req.body?.description ? String(req.body.description) : undefined,
      })
      .where(eq(roles.id, roleId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Role not found.' });

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityType: 'role',
      entityId: updated.slug,
      details: { permissionCount: permissions.length },
    });

    return res.json({ role: { ...updated, permissions } });
  } catch (error) {
    console.error('Update role error:', error);
    return res.status(500).json({ error: 'Failed to update role permissions.' });
  }
});

// ==================== TEAMS ====================

router.get('/teams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    let allTeams = await db.select().from(teams).orderBy(teams.name);
    const allEmps = await db.select().from(employees);
    const empById = new Map(allEmps.map((e) => [e.id, stripSensitiveEmployee(e, false)]));
    const allMembers = await db.select().from(teamMembers);

    if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      allTeams = allTeams.filter((t) => ledIds.includes(t.id) || t.id === actor.teamId);
    } else if (actor.roleSlug === 'staff') {
      allTeams = allTeams.filter((t) => t.id === actor.teamId);
    }

    const enriched = allTeams.map((t) => {
      const members = allMembers
        .filter((m) => m.teamId === t.id)
        .map((m) => ({
          ...m,
          employee: empById.get(m.employeeId) ?? null,
        }))
        .filter((m) => m.employee !== null && m.employee.status !== 'Shutdown');
      const leader = allEmps.find((e) => e.employeeId === t.teamLeaderEmployeeCode);
      return {
        ...t,
        leader: leader ? stripSensitiveEmployee(leader, false) : null,
        members,
        memberCount: members.length,
      };
    });

    return res.json({ teams: enriched });
  } catch (error) {
    console.error('List teams error:', error);
    return res.status(500).json({ error: 'Failed to load teams.' });
  }
});

router.post('/teams', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const name = String(req.body?.name ?? '').trim();
    const department = String(req.body?.department ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const teamLeaderEmployeeCode = req.body?.teamLeaderEmployeeCode
      ? String(req.body.teamLeaderEmployeeCode).trim().toUpperCase()
      : null;

    if (!name || !department) {
      return res.status(400).json({ error: 'Team name and department are required.' });
    }

    const [created] = await db
      .insert(teams)
      .values({ name, department, description, teamLeaderEmployeeCode })
      .returning();

    if (teamLeaderEmployeeCode) {
      const [leader] = await db
        .select()
        .from(employees)
        .where(eq(employees.employeeId, teamLeaderEmployeeCode))
        .limit(1);
      if (leader) {
        await db
          .insert(teamMembers)
          .values({ teamId: created.id, employeeId: leader.id, roleInTeam: 'Leader' })
          .onConflictDoNothing();
      }
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'TEAM_CREATED',
      entityType: 'team',
      entityId: created.id,
      details: { name, department },
    });

    realtimeHub.broadcast('team:updated', { entityId: created.id });
    return res.status(201).json({ team: created });
  } catch (error) {
    console.error('Create team error:', error);
    return res.status(400).json({ error: 'Failed to create team. Ensure the team name is unique.' });
  }
});

router.post('/teams/:id/members', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const teamId = Number(req.params.id);
    const employeeId = Number(req.body?.employeeId);
    const roleInTeam = req.body?.roleInTeam === 'Leader' ? 'Leader' : 'Member';

    const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId)).limit(1);
    if (!team || !emp) return res.status(404).json({ error: 'Team or employee not found.' });

    await db
      .insert(teamMembers)
      .values({ teamId, employeeId, roleInTeam })
      .onConflictDoUpdate({
        target: [teamMembers.teamId, teamMembers.employeeId],
        set: { roleInTeam },
      });

    if (roleInTeam === 'Leader') {
      await db
        .update(teams)
        .set({ teamLeaderEmployeeCode: emp.employeeId })
        .where(eq(teams.id, teamId));
    }

    await db.update(employees).set({ teamId, updatedAt: new Date() }).where(eq(employees.id, employeeId));

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'TEAM_MEMBER_ADDED',
      entityType: 'team',
      entityId: teamId,
      details: { employeeId: emp.employeeId, roleInTeam },
    });

    realtimeHub.broadcast('team:updated', { entityId: teamId });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Add team member error:', error);
    return res.status(500).json({ error: 'Failed to update team membership.' });
  }
});

router.delete('/teams/:id/members/:empId', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const teamId = Number(req.params.id);
    const empId = Number(req.params.empId);
    await db
      .delete(teamMembers)
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.employeeId, empId)));
    realtimeHub.broadcast('team:updated', { entityId: teamId });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Remove team member error:', error);
    return res.status(500).json({ error: 'Failed to remove member.' });
  }
});

// ==================== HOLIDAYS ====================

router.get('/holidays', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const rows = await db.select().from(holidays).orderBy(holidays.holidayDate);
    const filtered =
      actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr'
        ? rows
        : rows.filter((h) => h.scope === 'Organisation' || h.targetTeamId === actor.teamId);
    return res.json({ holidays: filtered });
  } catch (error) {
    console.error('List holidays error:', error);
    return res.status(500).json({ error: 'Failed to load holidays.' });
  }
});

// Declare one or more holidays: select dates + enter the reason. Festival holidays also greet staff on the day.
router.post('/holidays', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const name = String(req.body?.reason ?? req.body?.name ?? '').trim();
    const rawDates: unknown[] = Array.isArray(req.body?.holidayDates)
      ? req.body.holidayDates
      : req.body?.holidayDate
        ? [req.body.holidayDate]
        : [];
    const holidayDates = [...new Set(rawDates.map((d) => String(d).trim()))]
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    const isFestival = Boolean(req.body?.isFestival) || req.body?.category === 'Festival Holidays';
    const category = isFestival ? 'Festival Holidays' : String(req.body?.category ?? 'Organisation Holidays');
    const description = String(req.body?.description ?? '').trim();
    const scope = req.body?.scope === 'Team' ? 'Team' : 'Organisation';
    const targetTeamId = scope === 'Team' && req.body?.targetTeamId ? Number(req.body.targetTeamId) : null;

    if (!name) {
      return res.status(400).json({ error: 'Please enter the reason for the holiday.' });
    }
    if (holidayDates.length === 0) {
      return res.status(400).json({ error: 'Please select at least one date.' });
    }
    if (holidayDates.length > 62) {
      return res.status(400).json({ error: 'Select at most 62 dates at a time.' });
    }

    const created = await db
      .insert(holidays)
      .values(
        holidayDates.map((holidayDate) => ({
          name,
          holidayDate,
          description,
          category,
          scope,
          targetTeamId,
          createdById: actor.id,
        })),
      )
      .returning();

    // Notify every applicable active employee (single bulk insert)
    const activeStaff = await db.select().from(employees).where(eq(employees.status, 'Active'));
    const targets =
      scope === 'Organisation' ? activeStaff : activeStaff.filter((e) => e.teamId === targetTeamId);
    const dateList = holidayDates.join(', ');
    if (targets.length > 0) {
      await db.insert(notifications).values(
        targets.map((emp) => ({
          recipientEmployeeId: emp.id,
          title: isFestival ? `Festival Holiday: ${name}` : `Holiday Declared: ${name}`,
          message: `${name} holiday on ${dateList} has been added to your workspace calendar.`,
          category: 'holiday',
          relatedEntityType: 'holiday',
          relatedEntityId: created[0]?.id ?? null,
        })),
      );
      realtimeHub.broadcast('notification:created', { entityId: created[0]?.id });
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'HOLIDAY_CREATED',
      entityType: 'holiday',
      entityId: created.map((h) => h.id).join(','),
      details: { name, holidayDates, category, scope },
    });

    realtimeHub.broadcast('holiday:updated', { entityId: created[0]?.id });
    return res.status(201).json({ holidays: created, holiday: created[0] });
  } catch (error) {
    console.error('Create holiday error:', error);
    return res.status(500).json({ error: 'Failed to create holiday.' });
  }
});

router.delete('/holidays/:id', requireAuth, requireRoles('super_admin', 'admin_hr'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const id = Number(req.params.id);
    await db.delete(holidays).where(eq(holidays.id, id));
    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'HOLIDAY_DELETED',
      entityType: 'holiday',
      entityId: id,
    });
    realtimeHub.broadcast('holiday:updated', { entityId: id });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Delete holiday error:', error);
    return res.status(500).json({ error: 'Failed to delete holiday.' });
  }
});

// ==================== NOTIFICATIONS & ANNOUNCEMENTS ====================

router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientEmployeeId, actor.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    const unreadCount = rows.filter((n) => !n.isRead).length;
    return res.json({ notifications: rows, unreadCount });
  } catch (error) {
    console.error('List notifications error:', error);
    return res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.recipientEmployeeId, actor.id)));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    return res.status(500).json({ error: 'Failed to update notification.' });
  }
});

router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.recipientEmployeeId, actor.id));
    return res.json({ ok: true });
  } catch (error) {
    console.error('Read all notifications error:', error);
    return res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

router.get('/announcements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(30);
    const filtered = rows.filter((a) => {
      if (a.audience === 'All') return true;
      if (a.audience === 'Admins') return actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr';
      return a.targetTeamId === actor.teamId || actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr';
    });
    return res.json({ announcements: filtered });
  } catch (error) {
    console.error('List announcements error:', error);
    return res.status(500).json({ error: 'Failed to load announcements.' });
  }
});

router.post('/announcements', requireAuth, requireRoles('super_admin', 'admin_hr', 'team_leader'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const title = String(req.body?.title ?? '').trim();
    const body = String(req.body?.body ?? '').trim();
    const audience = String(req.body?.audience ?? 'All');
    const priority = req.body?.priority === 'High' ? 'High' : 'Normal';
    const targetTeamId = req.body?.targetTeamId ? Number(req.body.targetTeamId) : actor.teamId;

    if (!title || !body) {
      return res.status(400).json({ error: 'Announcement title and message body are required.' });
    }

    const [created] = await db
      .insert(announcements)
      .values({
        title,
        body,
        audience: actor.roleSlug === 'team_leader' ? 'Team' : audience,
        targetTeamId: audience === 'Team' || actor.roleSlug === 'team_leader' ? targetTeamId : null,
        priority,
        createdById: actor.id,
      })
      .returning();

    const allActive = await db.select().from(employees).where(eq(employees.status, 'Active'));
    const recipients = allActive.filter((e) => {
      if (created.audience === 'All') return true;
      if (created.audience === 'Admins') return e.roleSlug === 'super_admin' || e.roleSlug === 'admin_hr';
      return e.teamId === created.targetTeamId;
    });

    for (const r of recipients) {
      await pushNotification({
        recipientEmployeeId: r.id,
        title: `Announcement: ${title}`,
        message: body.slice(0, 140),
        category: 'announcement',
        relatedEntityType: 'announcement',
        relatedEntityId: created.id,
      });
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'ANNOUNCEMENT_PUBLISHED',
      entityType: 'announcement',
      entityId: created.id,
      details: { title, audience: created.audience },
    });

    realtimeHub.broadcast('announcement:created', { entityId: created.id });
    return res.status(201).json({ announcement: created });
  } catch (error) {
    console.error('Create announcement error:', error);
    return res.status(500).json({ error: 'Failed to publish announcement.' });
  }
});

// ==================== AUDIT LOGS & SETTINGS ====================

router.get('/audit-logs', requireAuth, requireRoles('super_admin', 'admin_hr'), async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    return res.json({ logs: rows });
  } catch (error) {
    console.error('Audit logs error:', error);
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

router.get('/settings', requireAuth, async (_req, res) => {
  try {
    const [settings] = await db.select().from(organisationSettings).limit(1);
    return res.json({ settings });
  } catch (error) {
    console.error('Get settings error:', error);
    return res.status(500).json({ error: 'Failed to load organisation settings.' });
  }
});

router.patch('/settings', requireAuth, requireRoles('super_admin'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const [current] = await db.select().from(organisationSettings).limit(1);
    if (!current) return res.status(404).json({ error: 'Settings not initialized.' });

    const body = req.body ?? {};
    const [updated] = await db
      .update(organisationSettings)
      .set({
        defaultShiftStart: body.defaultShiftStart ?? current.defaultShiftStart,
        defaultShiftEnd: body.defaultShiftEnd ?? current.defaultShiftEnd,
        gracePeriodMinutes:
          body.gracePeriodMinutes !== undefined ? Number(body.gracePeriodMinutes) : current.gracePeriodMinutes,
        absenceDeadlineTime: body.absenceDeadlineTime ?? current.absenceDeadlineTime,
        halfDayThresholdHours:
          body.halfDayThresholdHours !== undefined
            ? Number(body.halfDayThresholdHours)
            : current.halfDayThresholdHours,
        defaultBreakMinutes:
          body.defaultBreakMinutes !== undefined ? Number(body.defaultBreakMinutes) : current.defaultBreakMinutes,
        leaveApprovalHierarchy: body.leaveApprovalHierarchy ?? current.leaveApprovalHierarchy,
        retentionDays: body.retentionDays !== undefined ? Number(body.retentionDays) : current.retentionDays,
        updatedAt: new Date(),
      })
      .where(eq(organisationSettings.id, current.id))
      .returning();

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'SETTINGS_UPDATED',
      entityType: 'organisation_settings',
      entityId: updated.id,
      details: {
        shift: `${updated.defaultShiftStart}-${updated.defaultShiftEnd}`,
        gracePeriodMinutes: updated.gracePeriodMinutes,
        leaveApprovalHierarchy: updated.leaveApprovalHierarchy,
      },
    });

    realtimeHub.broadcast('settings:updated');
    return res.json({ settings: updated });
  } catch (error) {
    console.error('Update settings error:', error);
    return res.status(500).json({ error: 'Failed to save organisation settings.' });
  }
});

// Keep TypeScript happy for unused helper imports
export { inArray };
export default router;
