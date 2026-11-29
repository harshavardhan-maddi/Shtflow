import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  attendance,
  attendanceCorrections,
  attendanceSessions,
  dailyReports,
  employees,
  holidays,
  leaveRequests,
  organisationSettings,
  permissionRequests,
  subtasks,
  tasks,
  taskUpdates,
  teams,
} from '../../db/schema.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../../middleware/auth.ts';
import {
  calculateWorkedMinutes,
  canActorApproveLeave,
  computeAttendanceStatus,
  computeNotPunchedInCandidates,
  evaluateAbsenceRule,
  generateCsvContent,
  getIstDateString,
  getIstTimeHHMM,
  getTargetWorkMinutes,
  isWeeklyOffDate,
  isWorkforceCandidate,
  sanitizeLeaveForViewer,
  validateTaskTransition,
  type RoleSlug,
  type TaskStatus,
} from '../../utils/workforce.ts';
import { getLedTeamIds, pushNotification, stripSensitiveEmployee, writeAuditLog } from '../helpers.ts';
import { realtimeHub } from '../realtime.ts';

const router = Router();

/**
 * Status to display for an attendance record. While an employee is still punched in today,
 * the status turns 'Present' (green) as soon as the elapsed time reaches their target work time;
 * until then it shows 'Partial'. Completed days keep the status stored at punch-out.
 */
function resolveLiveAttendanceStatus(
  rec: { status: string; workDate: string; firstPunchInAt: Date | null; lastPunchOutAt: Date | null },
  emp: { dailyWorkingHours?: number | null } | undefined,
  today: string,
): string {
  if (rec.workDate !== today || rec.lastPunchOutAt || !rec.firstPunchInAt) return rec.status;
  if (!['Present', 'Partial', 'Late', 'Half Day', 'Incomplete Punch'].includes(rec.status)) return rec.status;
  const elapsed = Math.max(0, Math.floor((Date.now() - new Date(rec.firstPunchInAt).getTime()) / 60000));
  return computeAttendanceStatus({
    totalWorkedMinutes: elapsed,
    targetWorkMinutes: getTargetWorkMinutes(emp ?? {}),
  });
}

// ==================== OVERVIEW DASHBOARD ANALYTICS ====================

router.get('/dashboard/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const today = getIstDateString();
    const nowHHMM = getIstTimeHHMM();

    const [settings] = await db.select().from(organisationSettings).limit(1);
    const allEmps = await db.select().from(employees);
    const allTeams = await db.select().from(teams);
    const allAttendance = await db.select().from(attendance);
    const activeSessions = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.isActive, true));
    const allTasks = await db.select().from(tasks).orderBy(desc(tasks.updatedAt));
    const allLeaves = await db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt));
    const allPerms = await db.select().from(permissionRequests).orderBy(desc(permissionRequests.createdAt));
    const allReports = await db.select().from(dailyReports).orderBy(desc(dailyReports.createdAt));
    const allHolidays = await db.select().from(holidays).orderBy(holidays.holidayDate);
    const allCorrections = await db
      .select()
      .from(attendanceCorrections)
      .where(eq(attendanceCorrections.status, 'Pending'));

    const candidateEmps = allEmps.filter((e) => isWorkforceCandidate(e));
    const candidateIdSet = new Set(candidateEmps.map((e) => e.id));
    const activeEmps = candidateEmps.filter((e) => e.status !== 'Inactive' && e.status !== 'Shutdown');
    const candidateAttendance = allAttendance.filter((a) => candidateIdSet.has(a.employeeId));
    const todayAtt = candidateAttendance.filter((a) => a.workDate === today);
    const todayAttByEmp = new Map(todayAtt.map((a) => [a.employeeId, a]));

    const approvedTodayLeaveEmpIds = new Set(
      allLeaves
        .filter((l) => l.status === 'Approved' && l.startDate <= today && l.endDate >= today)
        .map((l) => l.employeeId),
    );
    const isTodayHoliday = allHolidays.some((h) => h.holidayDate === today && h.scope === 'Organisation');

    let presentToday = 0;
    let lateToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;
    let notPunchedYet = 0;

    for (const emp of activeEmps) {
      const addedDate = emp.createdAt ? getIstDateString(new Date(emp.createdAt)) : emp.dateOfJoining;
      const rec = todayAttByEmp.get(emp.id);
      if (rec) {
        if (rec.status === 'Present' || rec.status === 'Partial' || rec.status === 'Half Day') presentToday++;
        else if (rec.status === 'Late') {
          presentToday++;
          lateToday++;
        } else if (rec.status === 'On Leave') onLeaveToday++;
        else if (rec.status === 'Absent') absentToday++;
      } else {
        const evalRes = evaluateAbsenceRule({
          workDate: today,
          todayIstDate: today,
          currentIstHHMM: nowHHMM,
          absenceDeadlineHHMM: settings?.absenceDeadlineTime ?? '13:00',
          hasAttendanceRecord: false,
          isHoliday: isTodayHoliday,
          isWeeklyOff: isWeeklyOffDate(today),
          isOnApprovedLeave: approvedTodayLeaveEmpIds.has(emp.id),
          staffAddedDate: addedDate,
          dateOfJoining: emp.dateOfJoining,
        });
        if (evalRes === 'On Leave') onLeaveToday++;
        else if (evalRes === 'Absent') absentToday++;
        else if (evalRes === 'Pending') notPunchedYet++;
      }
    }

    const todayActiveSessions = activeSessions.filter(
      (s) => getIstDateString(new Date(s.punchInAt)) === today,
    );
    const currentlyWorking = todayActiveSessions.filter((s) => candidateIdSet.has(s.employeeId)).length;
    const totalActiveTasks = allTasks.filter(
      (t) => !['Completed', 'Cancelled'].includes(t.status),
    ).length;
    const completedTasks = allTasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = allTasks.filter(
      (t) => t.status === 'Overdue' || (!['Completed', 'Cancelled'].includes(t.status) && t.dueDate < today),
    ).length;
    const pendingLeaves = allLeaves.filter((l) => l.status === 'Pending' || l.status === 'Under Review').length;
    const pendingPermissions = allPerms.filter((p) => p.status === 'Pending' || p.status === 'Under Review').length;

    // 7-day attendance trend chart
    const attendanceTrend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getIstDateString(d);
      const dayRecords = candidateAttendance.filter((a) => a.workDate === dateStr);
      const presentCount = dayRecords.filter((a) => ['Present', 'Partial', 'Half Day'].includes(a.status)).length;
      const lateCount = dayRecords.filter((a) => a.status === 'Late').length;
      const leaveCount = dayRecords.filter((a) => a.status === 'On Leave').length;
      const absentCount = dayRecords.filter((a) => a.status === 'Absent').length;
      attendanceTrend.push({
        date: dateStr.slice(5),
        present: presentCount,
        late: lateCount,
        onLeave: leaveCount,
        absent: absentCount,
      });
    }

    // Task completion breakdown
    const statusOrder = ['Assigned', 'In Progress', 'Submitted for Review', 'Completed', 'Overdue'];
    const taskBreakdown = statusOrder.map((st) => ({
      status: st,
      count: allTasks.filter((t) => t.status === st).length,
    }));

    // Team performance metrics
    const teamPerformance = allTeams.map((team) => {
      const teamTasks = allTasks.filter((t) => t.assignedTeamId === team.id);
      const completed = teamTasks.filter((t) => t.status === 'Completed').length;
      const avgProgress =
        teamTasks.length > 0
          ? Math.round(teamTasks.reduce((sum, t) => sum + t.progressPercent, 0) / teamTasks.length)
          : 0;
      const memberCount = candidateEmps.filter(
        (e) => e.teamId === team.id && e.status !== 'Inactive' && e.status !== 'Shutdown',
      ).length;
      return {
        teamId: team.id,
        name: team.name,
        shortName: team.name.split(' ').slice(0, 2).join(' '),
        memberCount,
        totalTasks: teamTasks.length,
        completedTasks: completed,
        avgProgress,
      };
    });

    const teamNameById = new Map(allTeams.map((t) => [t.id, t.name]));
    const activeSessionEmpIds = new Set(todayActiveSessions.map((s) => s.employeeId));
    let scopedCandidatesForNotPunched = activeEmps;
    if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      scopedCandidatesForNotPunched = activeEmps.filter(
        (e) => e.teamId !== null && ledIds.includes(e.teamId),
      );
    } else if (actor.roleSlug === 'staff') {
      scopedCandidatesForNotPunched = [];
    }

    const notPunchedInCandidates = computeNotPunchedInCandidates({
      employees: scopedCandidatesForNotPunched,
      todayIstDate: today,
      currentIstHHMM: nowHHMM,
      absenceDeadlineHHMM: settings?.absenceDeadlineTime ?? '13:00',
      todayAttendanceByEmpId: todayAttByEmp,
      activeSessionEmpIds,
      approvedLeaveEmpIds: approvedTodayLeaveEmpIds,
      // No one is expected to punch in on a holiday or the Sunday weekly off
      isTodayHoliday: isTodayHoliday || isWeeklyOffDate(today),
      teamNameById,
    });

    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    const recentRequests = allLeaves.slice(0, 5).map((l) => ({
      id: l.id,
      type: l.leaveType,
      employeeName: empMap.get(l.employeeId)?.fullName ?? 'Staff',
      employeeCode: empMap.get(l.employeeId)?.employeeId ?? '',
      startDate: l.startDate,
      endDate: l.endDate,
      status: l.status,
    }));

    const upcomingHolidays = allHolidays.filter((h) => h.holidayDate >= today).slice(0, 5);
    const todayReportsSubmitted = new Set(allReports.filter((r) => r.reportDate === today).map((r) => r.employeeId))
      .size;

    return res.json({
      today,
      viewerRole: actor.roleSlug,
      kpis: {
        totalEmployees: candidateEmps.length,
        activeEmployees: activeEmps.length,
        presentToday,
        lateToday,
        absentToday,
        onLeaveToday,
        notPunchedYet: notPunchedInCandidates.length,
        currentlyWorking,
        totalActiveTasks,
        completedTasks,
        overdueTasks,
        pendingLeaves,
        pendingPermissions,
        pendingCorrections: allCorrections.length,
        todayReportsSubmitted,
      },
      notPunchedInCandidates,
      attendanceTrend,
      taskBreakdown,
      teamPerformance,
      recentRequests,
      upcomingHolidays,
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    return res.status(500).json({ error: 'Failed to compute dashboard analytics.' });
  }
});

// ==================== ATTENDANCE SYSTEM ====================

router.get('/attendance/today', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const today = getIstDateString();
    const [record] = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.employeeId, emp.id), eq(attendance.workDate, today)))
      .limit(1);

    const rawActiveSessions = await db
      .select()
      .from(attendanceSessions)
      .where(and(eq(attendanceSessions.employeeId, emp.id), eq(attendanceSessions.isActive, true)));
    const activeSession = rawActiveSessions.find(
      (s) => getIstDateString(new Date(s.punchInAt)) === today,
    );

    const sessionsToday = record
      ? await db
          .select()
          .from(attendanceSessions)
          .where(eq(attendanceSessions.attendanceId, record.id))
      : [];

    return res.json({
      workDate: today,
      serverNowIso: new Date().toISOString(),
      shiftStartTime: emp.shiftStartTime,
      shiftEndTime: emp.shiftEndTime,
      dailyWorkingHours: emp.dailyWorkingHours,
      breakDurationMinutes: emp.breakDurationMinutes,
      attendance: record ? { ...record, status: resolveLiveAttendanceStatus(record, emp, today) } : null,
      targetWorkMinutes: getTargetWorkMinutes(emp),
      activeSession: activeSession ?? null,
      sessionsToday,
      state: activeSession
        ? 'PUNCHED_IN'
        : record?.lastPunchOutAt
          ? 'COMPLETED'
          : 'NOT_PUNCHED_IN',
    });
  } catch (error) {
    console.error('Get today attendance error:', error);
    return res.status(500).json({ error: 'Failed to load today attendance status.' });
  }
});

router.post('/attendance/punch-in', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const source = req.body?.source === 'Web' ? 'Web' : 'Mobile';
    const serverNow = new Date();
    const today = getIstDateString(serverNow);

    // Rule: Only one active attendance session per employee for today; auto-close stale prior-day sessions
    const openSessions = await db
      .select()
      .from(attendanceSessions)
      .where(and(eq(attendanceSessions.employeeId, emp.id), eq(attendanceSessions.isActive, true)));

    for (const open of openSessions) {
      if (getIstDateString(new Date(open.punchInAt)) === today) {
        return res.status(409).json({
          error: 'You already have an active punch-in session. Please punch out before starting a new session.',
        });
      }
      await db
        .update(attendanceSessions)
        .set({ isActive: false })
        .where(eq(attendanceSessions.id, open.id));
    }


    // Check if today's attendance was already completed
    const [existingDay] = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.employeeId, emp.id), eq(attendance.workDate, today)))
      .limit(1);

    if (existingDay?.lastPunchOutAt) {
      return res.status(409).json({
        error: "Today's attendance is already completed. Submit an attendance correction request if needed.",
      });
    }

    // Target not reached yet at punch-in: 'Partial' until the target work time is reached
    const initialStatus = computeAttendanceStatus({
      totalWorkedMinutes: 0,
      targetWorkMinutes: getTargetWorkMinutes(emp),
    });

    let attRecord = existingDay;
    if (!attRecord) {
      const [inserted] = await db
        .insert(attendance)
        .values({
          employeeId: emp.id,
          workDate: today,
          status: initialStatus,
          firstPunchInAt: serverNow,
          totalWorkedMinutes: 0,
          breakMinutes: 0,
        })
        .returning();
      attRecord = inserted;
    } else {
      const [updated] = await db
        .update(attendance)
        .set({
          status: initialStatus,
          firstPunchInAt: attRecord.firstPunchInAt ?? serverNow,
          updatedAt: serverNow,
        })
        .where(eq(attendance.id, attRecord.id))
        .returning();
      attRecord = updated;
    }

    const [session] = await db
      .insert(attendanceSessions)
      .values({
        attendanceId: attRecord.id,
        employeeId: emp.id,
        punchInAt: serverNow,
        source,
        isActive: true,
      })
      .returning();

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'ATTENDANCE_PUNCH_IN',
      entityType: 'attendance',
      entityId: attRecord.id,
      details: { workDate: today, status: initialStatus, source },
    });

    realtimeHub.broadcast('attendance:updated', { entityId: attRecord.id, targetEmployeeId: emp.id });
    return res.status(201).json({
      attendance: attRecord,
      activeSession: session,
      state: 'PUNCHED_IN',
    });
  } catch (error) {
    console.error('Punch-in error:', error);
    return res.status(500).json({ error: 'Unable to record punch-in. Please try again.' });
  }
});

router.post('/attendance/punch-out', requireAuth, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const breakMinutes = Math.max(0, Math.min(240, Number(req.body?.breakMinutes ?? 0)));

    // Rule: Punch-out must be associated with an existing active punch-in
    const [activeSession] = await db
      .select()
      .from(attendanceSessions)
      .where(and(eq(attendanceSessions.employeeId, emp.id), eq(attendanceSessions.isActive, true)))
      .limit(1);

    if (!activeSession) {
      return res.status(400).json({
        error: 'No active punch-in session found. You must punch in before punching out.',
      });
    }

    const serverNow = new Date();
    const workedMinutes = calculateWorkedMinutes(activeSession.punchInAt, serverNow, breakMinutes);

    const [attRecord] = await db
      .select()
      .from(attendance)
      .where(eq(attendance.id, activeSession.attendanceId))
      .limit(1);

    // Reached target work time -> Present (full day); punched out earlier -> Partial
    const finalStatus = computeAttendanceStatus({
      totalWorkedMinutes: workedMinutes,
      targetWorkMinutes: getTargetWorkMinutes(emp),
    });

    const [closedSession] = await db
      .update(attendanceSessions)
      .set({
        punchOutAt: serverNow,
        durationMinutes: workedMinutes,
        breakMinutes,
        isActive: false,
      })
      .where(eq(attendanceSessions.id, activeSession.id))
      .returning();

    const [updatedAtt] = await db
      .update(attendance)
      .set({
        lastPunchOutAt: serverNow,
        totalWorkedMinutes: workedMinutes,
        breakMinutes,
        status: finalStatus,
        updatedAt: serverNow,
      })
      .where(eq(attendance.id, activeSession.attendanceId))
      .returning();

    await writeAuditLog({
      actorEmployeeId: emp.id,
      actorName: emp.fullName,
      actorRole: emp.roleSlug,
      action: 'ATTENDANCE_PUNCH_OUT',
      entityType: 'attendance',
      entityId: updatedAtt.id,
      details: { workedMinutes, breakMinutes, finalStatus },
    });

    realtimeHub.broadcast('attendance:updated', { entityId: updatedAtt.id, targetEmployeeId: emp.id });
    return res.json({
      attendance: updatedAtt,
      session: closedSession,
      state: 'COMPLETED',
    });
  } catch (error) {
    console.error('Punch-out error:', error);
    return res.status(500).json({ error: 'Unable to record punch-out. Please try again.' });
  }
});

router.get('/attendance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const dateFilter = String(req.query.date ?? '').trim();
    const empIdFilter = req.query.employeeId ? Number(req.query.employeeId) : null;

    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    let records = await db.select().from(attendance).orderBy(desc(attendance.workDate), desc(attendance.id));
    const activeSessions = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.isActive, true));
    const activeByEmp = new Map(activeSessions.map((s) => [s.employeeId, s]));

    if (actor.roleSlug === 'staff') {
      records = records.filter((r) => r.employeeId === actor.id);
    } else if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      records = records.filter((r) => {
        const e = empMap.get(r.employeeId);
        return r.employeeId === actor.id || (e?.teamId !== null && e?.teamId !== undefined && ledIds.includes(e.teamId));
      });
    }

    // Never show attendance records dated before the staff member joined
    records = records.filter((r) => {
      const e = empMap.get(r.employeeId);
      if (!e) return false;
      if (e.dateOfJoining && r.workDate < e.dateOfJoining) return false;
      return true;
    });

    if (dateFilter) records = records.filter((r) => r.workDate === dateFilter);
    if (empIdFilter) records = records.filter((r) => r.employeeId === empIdFilter);

    const today = getIstDateString();
    const nowHHMM = getIstTimeHHMM();
    const [settings] = await db.select().from(organisationSettings).limit(1);
    const allTeams = await db.select().from(teams);
    const allLeaves = await db.select().from(leaveRequests);
    const allHolidays = await db.select().from(holidays);
    const teamNameById = new Map(allTeams.map((t) => [t.id, t.name]));

    const approvedTodayLeaveEmpIds = new Set(
      allLeaves
        .filter((l) => l.status === 'Approved' && l.startDate <= today && l.endDate >= today)
        .map((l) => l.employeeId),
    );
    const isTodayHoliday = allHolidays.some((h) => h.holidayDate === today && h.scope === 'Organisation');
    const allTodayAttendance = await db.select().from(attendance).where(eq(attendance.workDate, today));
    const todayAttByEmp = new Map(allTodayAttendance.map((a) => [a.employeeId, a]));

    let scopedEmployeesForNotPunched = allEmps;
    if (actor.roleSlug === 'staff') {
      scopedEmployeesForNotPunched = [];
    } else if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      scopedEmployeesForNotPunched = allEmps.filter(
        (e) => e.teamId !== null && ledIds.includes(e.teamId),
      );
    }

    const todayActiveSessions = activeSessions.filter(
      (s) => getIstDateString(new Date(s.punchInAt)) === today,
    );
    const todayActiveByEmp = new Map(todayActiveSessions.map((s) => [s.employeeId, s]));

    const notPunchedInCandidates = computeNotPunchedInCandidates({
      employees: scopedEmployeesForNotPunched,
      todayIstDate: today,
      currentIstHHMM: nowHHMM,
      absenceDeadlineHHMM: settings?.absenceDeadlineTime ?? '13:00',
      todayAttendanceByEmpId: todayAttByEmp,
      activeSessionEmpIds: new Set(todayActiveSessions.map((s) => s.employeeId)),
      approvedLeaveEmpIds: approvedTodayLeaveEmpIds,
      // No one is expected to punch in on a holiday or the Sunday weekly off
      isTodayHoliday: isTodayHoliday || isWeeklyOffDate(today),
      teamNameById,
    });

    const enriched = records.slice(0, 150).map((r) => {
      const e = empMap.get(r.employeeId);
      const active = todayActiveByEmp.get(r.employeeId);
      return {
        ...r,
        status: resolveLiveAttendanceStatus(r, e, today),
        employeeName: e?.fullName ?? 'Unknown',
        employeeCode: e?.employeeId ?? '',
        department: e?.department ?? '',
        designation: e?.designation ?? '',
        isCurrentlyWorking: Boolean(active && r.workDate === today),
      };
    });

    return res.json({ records: enriched, notPunchedInCandidates });
  } catch (error) {
    console.error('List attendance error:', error);
    return res.status(500).json({ error: 'Failed to load attendance history.' });
  }
});

router.get('/attendance/corrections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    let rows = await db
      .select()
      .from(attendanceCorrections)
      .orderBy(desc(attendanceCorrections.createdAt));
    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));

    if (actor.roleSlug === 'staff') {
      rows = rows.filter((c) => c.employeeId === actor.id);
    }

    return res.json({
      corrections: rows.map((c) => ({
        ...c,
        employeeName: empMap.get(c.employeeId)?.fullName ?? 'Unknown',
        employeeCode: empMap.get(c.employeeId)?.employeeId ?? '',
      })),
    });
  } catch (error) {
    console.error('List corrections error:', error);
    return res.status(500).json({ error: 'Failed to load attendance correction requests.' });
  }
});

router.post('/attendance/corrections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const workDate = String(req.body?.workDate ?? '').trim();
    const requestedPunchIn = String(req.body?.requestedPunchIn ?? '').trim();
    const requestedPunchOut = String(req.body?.requestedPunchOut ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();

    if (!workDate || !requestedPunchIn || !requestedPunchOut || !reason) {
      return res.status(400).json({ error: 'Date, requested punch times, and reason are required.' });
    }

    const [created] = await db
      .insert(attendanceCorrections)
      .values({
        employeeId: actor.id,
        workDate,
        requestedPunchIn,
        requestedPunchOut,
        reason,
        status: 'Pending',
      })
      .returning();

    // Notify Admins
    const admins = await db
      .select()
      .from(employees)
      .where(eq(employees.roleSlug, 'super_admin'));
    for (const adm of admins) {
      await pushNotification({
        recipientEmployeeId: adm.id,
        title: 'Attendance Correction Request',
        message: `${actor.fullName} requested an attendance correction for ${workDate}.`,
        category: 'attendance',
        relatedEntityType: 'attendance_correction',
        relatedEntityId: created.id,
      });
    }

    realtimeHub.broadcast('attendance:updated', { entityId: created.id });
    return res.status(201).json({ correction: created });
  } catch (error) {
    console.error('Create correction error:', error);
    return res.status(500).json({ error: 'Failed to submit attendance correction request.' });
  }
});

router.patch(
  '/attendance/corrections/:id',
  requireAuth,
  requireRoles('super_admin', 'admin_hr'),
  async (req: AuthRequest, res) => {
    try {
      const actor = req.employee!;
      const id = Number(req.params.id);
      const decision = req.body?.status === 'Approved' ? 'Approved' : 'Rejected';
      const reviewComment = String(req.body?.reviewComment ?? '').trim();

      const [existing] = await db
        .select()
        .from(attendanceCorrections)
        .where(eq(attendanceCorrections.id, id))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Correction request not found.' });

      if (existing.employeeId === actor.id) {
        return res.status(403).json({ error: 'You cannot approve your own attendance correction.' });
      }

      const [updated] = await db
        .update(attendanceCorrections)
        .set({
          status: decision,
          reviewedById: actor.id,
          reviewComment,
          reviewedAt: new Date(),
        })
        .where(eq(attendanceCorrections.id, id))
        .returning();

      if (decision === 'Approved') {
        const startTs = new Date(`${existing.workDate}T${existing.requestedPunchIn}:00+05:30`);
        const endTs = new Date(`${existing.workDate}T${existing.requestedPunchOut}:00+05:30`);
        const worked = calculateWorkedMinutes(startTs, endTs, 60);
        const [correctionEmp] = await db
          .select()
          .from(employees)
          .where(eq(employees.id, existing.employeeId))
          .limit(1);
        const correctedStatus = computeAttendanceStatus({
          totalWorkedMinutes: worked,
          targetWorkMinutes: getTargetWorkMinutes(correctionEmp ?? {}),
        });

        await db
          .insert(attendance)
          .values({
            employeeId: existing.employeeId,
            workDate: existing.workDate,
            status: correctedStatus,
            firstPunchInAt: startTs,
            lastPunchOutAt: endTs,
            totalWorkedMinutes: worked,
            breakMinutes: 60,
            notes: `Approved correction: ${existing.reason}`,
          })
          .onConflictDoUpdate({
            target: [attendance.employeeId, attendance.workDate],
            set: {
              status: correctedStatus,
              firstPunchInAt: startTs,
              lastPunchOutAt: endTs,
              totalWorkedMinutes: worked,
              notes: `Approved correction: ${existing.reason}`,
              updatedAt: new Date(),
            },
          });
      }

      await pushNotification({
        recipientEmployeeId: existing.employeeId,
        title: `Attendance Correction ${decision}`,
        message: `Your attendance correction for ${existing.workDate} was ${decision.toLowerCase()}.`,
        category: 'attendance',
      });

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.roleSlug,
        action: `ATTENDANCE_CORRECTION_${decision.toUpperCase()}`,
        entityType: 'attendance_correction',
        entityId: id,
      });

      realtimeHub.broadcast('attendance:updated', { targetEmployeeId: existing.employeeId });
      return res.json({ correction: updated });
    } catch (error) {
      console.error('Review correction error:', error);
      return res.status(500).json({ error: 'Failed to process attendance correction.' });
    }
  },
);

// ==================== TASK MANAGEMENT ====================

router.get('/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const statusFilter = String(req.query.status ?? '').trim();
    const priorityFilter = String(req.query.priority ?? '').trim();
    const search = String(req.query.search ?? '').trim().toLowerCase();

    let rows = await db.select().from(tasks).orderBy(desc(tasks.updatedAt));
    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    const allTeams = await db.select().from(teams);
    const teamMap = new Map(allTeams.map((t) => [t.id, t]));
    const allSubtasks = await db.select().from(subtasks);
    const allUpdates = await db.select().from(taskUpdates).orderBy(desc(taskUpdates.createdAt));

    if (actor.roleSlug === 'staff') {
      rows = rows.filter((t) => t.assignedEmployeeId === actor.id);
    } else if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      rows = rows.filter(
        (t) =>
          t.assignedEmployeeId === actor.id ||
          t.assignedTeamLeaderId === actor.id ||
          (t.assignedTeamId !== null && ledIds.includes(t.assignedTeamId)),
      );
    }

    if (statusFilter) rows = rows.filter((t) => t.status === statusFilter);
    if (priorityFilter) rows = rows.filter((t) => t.priority === priorityFilter);
    if (search) {
      rows = rows.filter(
        (t) =>
          t.title.toLowerCase().includes(search) ||
          t.taskCode.toLowerCase().includes(search) ||
          t.category.toLowerCase().includes(search),
      );
    }

    const enriched = rows.map((t) => ({
      ...t,
      assigneeName: t.assignedEmployeeId ? empMap.get(t.assignedEmployeeId)?.fullName ?? 'Unassigned' : 'Unassigned',
      assigneeCode: t.assignedEmployeeId ? empMap.get(t.assignedEmployeeId)?.employeeId ?? '' : '',
      teamName: t.assignedTeamId ? teamMap.get(t.assignedTeamId)?.name ?? 'General' : 'General',
      teamLeaderName: t.assignedTeamLeaderId ? empMap.get(t.assignedTeamLeaderId)?.fullName ?? '' : '',
      referenceLinks: JSON.parse(t.referenceLinksJson || '[]'),
      attachments: JSON.parse(t.attachmentsJson || '[]'),
      subtasks: allSubtasks.filter((s) => s.taskId === t.id),
      updates: allUpdates
        .filter((u) => u.taskId === t.id)
        .slice(0, 12)
        .map((u) => ({
          ...u,
          authorName: empMap.get(u.employeeId)?.fullName ?? 'Staff',
          authorCode: empMap.get(u.employeeId)?.employeeId ?? '',
        })),
    }));

    return res.json({ tasks: enriched });
  } catch (error) {
    console.error('List tasks error:', error);
    return res.status(500).json({ error: 'Failed to load tasks.' });
  }
});

router.post('/tasks', requireAuth, requireRoles('super_admin', 'admin_hr', 'team_leader'), async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const body = req.body ?? {};
    const title = String(body.title ?? '').trim();
    const description = String(body.description ?? '').trim();
    const dueDate = String(body.dueDate ?? '').trim();

    if (!title || !description || !dueDate) {
      return res.status(400).json({ error: 'Task title, description, and due date are required.' });
    }

    const assignedEmployeeId = body.assignedEmployeeId ? Number(body.assignedEmployeeId) : null;
    const assignedTeamId = body.assignedTeamId ? Number(body.assignedTeamId) : actor.teamId;

    // Team Leaders may only assign within their authorized teams
    if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      if (assignedTeamId && !ledIds.includes(assignedTeamId)) {
        return res.status(403).json({ error: 'Team leaders can only assign tasks within their assigned teams.' });
      }
    }

    const existingTasks = await db.select({ id: tasks.id }).from(tasks);
    const taskCode = `SHT-TSK-${1001 + existingTasks.length + Math.floor(Math.random() * 50)}`;

    const [created] = await db
      .insert(tasks)
      .values({
        taskCode,
        title,
        description,
        category: String(body.category ?? 'Engineering'),
        priority: String(body.priority ?? 'Medium'),
        status: 'Assigned',
        assignedEmployeeId,
        assignedTeamId,
        assignedTeamLeaderId: body.assignedTeamLeaderId
          ? Number(body.assignedTeamLeaderId)
          : actor.roleSlug === 'team_leader'
            ? actor.id
            : null,
        createdById: actor.id,
        startDate: String(body.startDate ?? getIstDateString()),
        dueDate,
        estimatedHours: Number(body.estimatedHours ?? 8),
        progressPercent: 0,
        requiresReview: body.requiresReview !== false,
        instructions: String(body.instructions ?? ''),
        expectedDeliverables: String(body.expectedDeliverables ?? ''),
        referenceLinksJson: JSON.stringify(Array.isArray(body.referenceLinks) ? body.referenceLinks : []),
        attachmentsJson: JSON.stringify(Array.isArray(body.attachments) ? body.attachments : []),
      })
      .returning();

    if (assignedEmployeeId) {
      await pushNotification({
        recipientEmployeeId: assignedEmployeeId,
        title: `New Task Assigned: ${created.taskCode}`,
        message: `${actor.fullName} assigned "${title}" (Due ${dueDate}).`,
        category: 'task',
        relatedEntityType: 'task',
        relatedEntityId: created.id,
      });
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'TASK_CREATED',
      entityType: 'task',
      entityId: created.taskCode,
      details: { title, priority: created.priority, assignedEmployeeId },
    });

    realtimeHub.broadcast('task:updated', { entityId: created.id, targetEmployeeId: assignedEmployeeId ?? undefined });
    return res.status(201).json({ task: created });
  } catch (error) {
    console.error('Create task error:', error);
    return res.status(500).json({ error: 'Failed to create task.' });
  }
});

router.patch('/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const taskId = Number(req.params.id);
    const body = req.body ?? {};

    const [existing] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Task not found.' });

    // Ownership check for staff
    if (actor.roleSlug === 'staff' && existing.assignedEmployeeId !== actor.id) {
      return res.status(403).json({ error: 'You can only update tasks assigned to you.' });
    }

    const nextStatus = (body.status ?? existing.status) as TaskStatus;
    const transitionCheck = validateTaskTransition({
      currentStatus: existing.status as TaskStatus,
      nextStatus,
      actorRole: actor.roleSlug as RoleSlug,
      requiresReview: existing.requiresReview,
    });

    if (!transitionCheck.allowed) {
      return res.status(403).json({ error: transitionCheck.reason });
    }

    const progressPercent =
      body.progressPercent !== undefined
        ? Math.max(0, Math.min(100, Number(body.progressPercent)))
        : nextStatus === 'Completed'
          ? 100
          : existing.progressPercent;

    const [updated] = await db
      .update(tasks)
      .set({
        status: nextStatus,
        progressPercent,
        priority: body.priority ?? existing.priority,
        dueDate: body.dueDate ?? existing.dueDate,
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();

    // Add timeline entry if progress or status changed
    if (body.comment || body.workCompleted || nextStatus !== existing.status || progressPercent !== existing.progressPercent) {
      await db.insert(taskUpdates).values({
        taskId,
        employeeId: actor.id,
        updateType: body.updateType || (nextStatus === 'Submitted for Review' ? 'review' : 'progress'),
        progressPercent,
        workCompleted: String(body.workCompleted ?? ''),
        workRemaining: String(body.workRemaining ?? ''),
        challengesFaced: String(body.challengesFaced ?? ''),
        comment: String(body.comment ?? `Status updated to ${nextStatus} (${progressPercent}%)`),
      });
    }

    // Notify Team Leader or Assignee
    if (nextStatus === 'Submitted for Review' && existing.assignedTeamLeaderId) {
      await pushNotification({
        recipientEmployeeId: existing.assignedTeamLeaderId,
        title: `Task Submitted for Review: ${existing.taskCode}`,
        message: `${actor.fullName} submitted "${existing.title}" for review.`,
        category: 'task',
        relatedEntityType: 'task',
        relatedEntityId: taskId,
      });
    } else if (
      ['Completed', 'Revision Required'].includes(nextStatus) &&
      existing.assignedEmployeeId &&
      existing.assignedEmployeeId !== actor.id
    ) {
      await pushNotification({
        recipientEmployeeId: existing.assignedEmployeeId,
        title: `Task ${nextStatus}: ${existing.taskCode}`,
        message: `${actor.fullName} marked "${existing.title}" as ${nextStatus}.`,
        category: 'task',
        relatedEntityType: 'task',
        relatedEntityId: taskId,
      });
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: 'TASK_UPDATED',
      entityType: 'task',
      entityId: existing.taskCode,
      details: { status: nextStatus, progressPercent },
    });

    realtimeHub.broadcast('task:updated', { entityId: taskId });
    return res.json({ task: updated });
  } catch (error) {
    console.error('Update task error:', error);
    return res.status(500).json({ error: 'Failed to update task.' });
  }
});

router.post('/tasks/:id/subtasks', requireAuth, requireRoles('super_admin', 'admin_hr', 'team_leader'), async (req: AuthRequest, res) => {
  try {
    const taskId = Number(req.params.id);
    const title = String(req.body?.title ?? '').trim();
    if (!title) return res.status(400).json({ error: 'Subtask title is required.' });

    const [created] = await db
      .insert(subtasks)
      .values({
        taskId,
        title,
        assignedEmployeeId: req.body?.assignedEmployeeId ? Number(req.body.assignedEmployeeId) : null,
        dueDate: String(req.body?.dueDate ?? ''),
      })
      .returning();

    realtimeHub.broadcast('task:updated', { entityId: taskId });
    return res.status(201).json({ subtask: created });
  } catch (error) {
    console.error('Create subtask error:', error);
    return res.status(500).json({ error: 'Failed to add subtask.' });
  }
});

router.patch('/subtasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const isCompleted = Boolean(req.body?.isCompleted);
    const [updated] = await db
      .update(subtasks)
      .set({ isCompleted })
      .where(eq(subtasks.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Subtask not found.' });
    realtimeHub.broadcast('task:updated', { entityId: updated.taskId });
    return res.json({ subtask: updated });
  } catch (error) {
    console.error('Toggle subtask error:', error);
    return res.status(500).json({ error: 'Failed to update subtask.' });
  }
});

// ==================== DAILY WORK REPORTS ====================

router.get('/daily-reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const dateFilter = String(req.query.date ?? '').trim();

    let rows = await db.select().from(dailyReports).orderBy(desc(dailyReports.reportDate), desc(dailyReports.createdAt));
    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    const allTasks = await db.select().from(tasks);
    const taskMap = new Map(allTasks.map((t) => [t.id, t]));

    if (actor.roleSlug === 'staff') {
      rows = rows.filter((r) => r.employeeId === actor.id);
    } else if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      rows = rows.filter((r) => {
        const e = empMap.get(r.employeeId);
        return r.employeeId === actor.id || (e?.teamId !== null && e?.teamId !== undefined && ledIds.includes(e.teamId));
      });
    }

    if (dateFilter) rows = rows.filter((r) => r.reportDate === dateFilter);

    const today = dateFilter || getIstDateString();
    const submittedEmpIds = new Set(rows.filter((r) => r.reportDate === today).map((r) => r.employeeId));
    const activeEmps = allEmps.filter((e) => e.status === 'Active' && isWorkforceCandidate(e));
    const missingSubmissions =
      actor.roleSlug === 'staff'
        ? []
        : activeEmps
            .filter((e) => !submittedEmpIds.has(e.id))
            .map((e) => stripSensitiveEmployee(e, false));

    return res.json({
      reports: rows.map((r) => ({
        ...r,
        employeeName: empMap.get(r.employeeId)?.fullName ?? 'Unknown',
        employeeCode: empMap.get(r.employeeId)?.employeeId ?? '',
        department: empMap.get(r.employeeId)?.department ?? '',
        taskCode: r.taskId ? taskMap.get(r.taskId)?.taskCode ?? '' : '',
        taskTitle: r.taskId ? taskMap.get(r.taskId)?.title ?? '' : 'General Operations',
        reviewerName: r.reviewedById ? empMap.get(r.reviewedById)?.fullName ?? '' : '',
      })),
      missingSubmissions,
    });
  } catch (error) {
    console.error('List daily reports error:', error);
    return res.status(500).json({ error: 'Failed to load daily work reports.' });
  }
});

router.post('/daily-reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const body = req.body ?? {};
    const workCompleted = String(body.workCompleted ?? '').trim();
    if (!workCompleted) {
      return res.status(400).json({ error: 'Work completed today is required.' });
    }

    const taskId = body.taskId ? Number(body.taskId) : null;
    const progressPercent = Math.max(0, Math.min(100, Number(body.progressPercent ?? 0)));

    const [created] = await db
      .insert(dailyReports)
      .values({
        reportDate: String(body.reportDate ?? getIstDateString()),
        employeeId: actor.id,
        taskId,
        workCompleted,
        progressPercent,
        workRemaining: String(body.workRemaining ?? ''),
        challenges: String(body.challenges ?? ''),
        nextDayPlan: String(body.nextDayPlan ?? ''),
        reviewStatus: 'Pending',
      })
      .returning();

    if (taskId && progressPercent > 0) {
      await db
        .update(tasks)
        .set({ progressPercent, updatedAt: new Date() })
        .where(and(eq(tasks.id, taskId), eq(tasks.assignedEmployeeId, actor.id)));
    }

    if (actor.teamLeaderId) {
      await pushNotification({
        recipientEmployeeId: actor.teamLeaderId,
        title: 'Daily Work Report Received',
        message: `${actor.fullName} submitted their daily update (${progressPercent}% progress).`,
        category: 'report',
        relatedEntityType: 'daily_report',
        relatedEntityId: created.id,
      });
    }

    realtimeHub.broadcast('report:updated', { entityId: created.id });
    return res.status(201).json({ report: created });
  } catch (error) {
    console.error('Create daily report error:', error);
    return res.status(500).json({ error: 'Failed to submit daily work report.' });
  }
});

router.patch(
  '/daily-reports/:id/review',
  requireAuth,
  requireRoles('super_admin', 'admin_hr', 'team_leader'),
  async (req: AuthRequest, res) => {
    try {
      const actor = req.employee!;
      const id = Number(req.params.id);
      const reviewStatus =
        req.body?.reviewStatus === 'Correction Requested' ? 'Correction Requested' : 'Reviewed';
      const reviewComment = String(req.body?.reviewComment ?? '').trim();

      const [existing] = await db.select().from(dailyReports).where(eq(dailyReports.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Daily report not found.' });

      const [updated] = await db
        .update(dailyReports)
        .set({
          reviewStatus,
          reviewedById: actor.id,
          reviewComment,
          updatedAt: new Date(),
        })
        .where(eq(dailyReports.id, id))
        .returning();

      await pushNotification({
        recipientEmployeeId: existing.employeeId,
        title: `Daily Report ${reviewStatus}`,
        message: `${actor.fullName} reviewed your ${existing.reportDate} report${reviewComment ? `: ${reviewComment}` : '.'}`,
        category: 'report',
        relatedEntityType: 'daily_report',
        relatedEntityId: id,
      });

      realtimeHub.broadcast('report:updated', { entityId: id });
      return res.json({ report: updated });
    } catch (error) {
      console.error('Review daily report error:', error);
      return res.status(500).json({ error: 'Failed to review daily report.' });
    }
  },
);

// ==================== LEAVE & PERMISSION MANAGEMENT ====================

router.get('/leaves', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    let rows = await db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt));

    let ledMemberIds: number[] = [];
    if (actor.roleSlug === 'team_leader') {
      const ledTeamIds = await getLedTeamIds(actor);
      ledMemberIds = allEmps
        .filter((e) => (e.teamId !== null && ledTeamIds.includes(e.teamId)) || e.teamLeaderId === actor.id)
        .map((e) => e.id);
      rows = rows.filter((l) => l.employeeId === actor.id || ledMemberIds.includes(l.employeeId));
    } else if (actor.roleSlug === 'staff') {
      rows = rows.filter((l) => l.employeeId === actor.id);
    }

    const enriched = rows.map((l) => {
      const sanitized = sanitizeLeaveForViewer(l, {
        employeeId: actor.id,
        roleSlug: actor.roleSlug as RoleSlug,
        ledTeamMemberIds: ledMemberIds,
      });
      const e = empMap.get(l.employeeId);
      return {
        ...sanitized,
        employeeName: e?.fullName ?? 'Unknown',
        employeeCode: e?.employeeId ?? '',
        department: e?.department ?? '',
      };
    });

    return res.json({ leaves: enriched });
  } catch (error) {
    console.error('List leaves error:', error);
    return res.status(500).json({ error: 'Failed to load leave requests.' });
  }
});

router.post('/leaves', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const body = req.body ?? {};
    const leaveType = String(body.leaveType ?? '').trim();
    const startDate = String(body.startDate ?? '').trim();
    const endDate = String(body.endDate ?? startDate).trim();
    const durationType = body.durationType === 'Half Day' ? 'Half Day' : 'Full Day';
    const reason = String(body.reason ?? '').trim();

    if (!leaveType || !startDate || !endDate || !reason) {
      return res.status(400).json({ error: 'Leave type, start date, end date, and reason are required.' });
    }
    if (endDate < startDate) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
    }

    const [created] = await db
      .insert(leaveRequests)
      .values({
        employeeId: actor.id,
        leaveType,
        startDate,
        endDate,
        durationType,
        reason,
        supportingDocName: String(body.supportingDocName ?? ''),
        contactDuringLeave: String(body.contactDuringLeave ?? ''),
        status: 'Pending',
        teamLeaderDecision: 'Pending',
      })
      .returning();

    if (actor.teamLeaderId) {
      await pushNotification({
        recipientEmployeeId: actor.teamLeaderId,
        title: 'Leave Request Received',
        message: `${actor.fullName} requested ${leaveType} (${startDate} to ${endDate}).`,
        category: 'leave',
        relatedEntityType: 'leave',
        relatedEntityId: created.id,
      });
    }

    const admins = await db.select().from(employees).where(eq(employees.roleSlug, 'super_admin'));
    for (const adm of admins) {
      if (adm.id !== actor.id && adm.id !== actor.teamLeaderId) {
        await pushNotification({
          recipientEmployeeId: adm.id,
          title: 'New Leave Application',
          message: `${actor.fullName} applied for ${leaveType} (${startDate} – ${endDate}).`,
          category: 'leave',
          relatedEntityType: 'leave',
          relatedEntityId: created.id,
        });
      }
    }

    realtimeHub.broadcast('leave:updated', { entityId: created.id });
    return res.status(201).json({ leave: created });
  } catch (error) {
    console.error('Apply leave error:', error);
    return res.status(500).json({ error: 'Failed to submit leave request.' });
  }
});

router.patch('/leaves/:id/review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const id = Number(req.params.id);
    const action = req.body?.action === 'Rejected' ? 'Rejected' : 'Approved';
    const comment = String(req.body?.comment ?? '').trim();

    const [leave] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id)).limit(1);
    if (!leave) return res.status(404).json({ error: 'Leave request not found.' });

    const [requester] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, leave.employeeId))
      .limit(1);
    const [settings] = await db.select().from(organisationSettings).limit(1);

    const permission = canActorApproveLeave({
      actorRole: actor.roleSlug as RoleSlug,
      actorEmployeeId: actor.id,
      requesterEmployeeId: leave.employeeId,
      requesterTeamLeaderId: requester?.teamLeaderId ?? null,
      hierarchy: settings?.leaveApprovalHierarchy ?? 'team_leader_then_admin',
    });

    if (!permission.allowed) {
      return res.status(403).json({ error: permission.reason });
    }

    let updated;
    if (permission.mode === 'recommend') {
      const nextStatus = action === 'Rejected' ? 'Rejected' : 'Under Review';
      [updated] = await db
        .update(leaveRequests)
        .set({
          status: nextStatus,
          teamLeaderDecision: action === 'Approved' ? 'Recommended' : 'Rejected',
          teamLeaderComment: comment,
          teamLeaderReviewedById: actor.id,
          updatedAt: new Date(),
        })
        .where(eq(leaveRequests.id, id))
        .returning();
    } else {
      [updated] = await db
        .update(leaveRequests)
        .set({
          status: action,
          finalDecisionById: actor.id,
          finalComment: comment,
          updatedAt: new Date(),
        })
        .where(eq(leaveRequests.id, id))
        .returning();
    }

    await pushNotification({
      recipientEmployeeId: leave.employeeId,
      title: `Leave Request ${updated.status}`,
      message: `Your ${leave.leaveType} (${leave.startDate} to ${leave.endDate}) is now ${updated.status}.`,
      category: 'leave',
      relatedEntityType: 'leave',
      relatedEntityId: id,
    });

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleSlug,
      action: `LEAVE_${updated.status.toUpperCase().replace(/\s+/g, '_')}`,
      entityType: 'leave_request',
      entityId: id,
      details: { employeeId: requester?.employeeId, comment },
    });

    realtimeHub.broadcast('leave:updated', { entityId: id, targetEmployeeId: leave.employeeId });
    return res.json({ leave: updated });
  } catch (error) {
    console.error('Review leave error:', error);
    return res.status(500).json({ error: 'Failed to process leave decision.' });
  }
});

router.patch('/leaves/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const id = Number(req.params.id);
    const [leave] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id)).limit(1);
    if (!leave || leave.employeeId !== actor.id) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }
    const [updated] = await db
      .update(leaveRequests)
      .set({ status: 'Cancelled', updatedAt: new Date() })
      .where(eq(leaveRequests.id, id))
      .returning();
    realtimeHub.broadcast('leave:updated', { entityId: id });
    return res.json({ leave: updated });
  } catch (error) {
    console.error('Cancel leave error:', error);
    return res.status(500).json({ error: 'Failed to cancel leave request.' });
  }
});

// ==================== PERMISSION REQUESTS ====================

router.get('/permissions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    let rows = await db.select().from(permissionRequests).orderBy(desc(permissionRequests.createdAt));

    if (actor.roleSlug === 'staff') {
      rows = rows.filter((p) => p.employeeId === actor.id);
    } else if (actor.roleSlug === 'team_leader') {
      const ledIds = await getLedTeamIds(actor);
      rows = rows.filter((p) => {
        const e = empMap.get(p.employeeId);
        return p.employeeId === actor.id || (e?.teamId !== null && e?.teamId !== undefined && ledIds.includes(e.teamId));
      });
    }

    return res.json({
      permissions: rows.map((p) => ({
        ...p,
        employeeName: empMap.get(p.employeeId)?.fullName ?? 'Unknown',
        employeeCode: empMap.get(p.employeeId)?.employeeId ?? '',
      })),
    });
  } catch (error) {
    console.error('List permissions error:', error);
    return res.status(500).json({ error: 'Failed to load permission requests.' });
  }
});

router.post('/permissions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const body = req.body ?? {};
    const permissionType = String(body.permissionType ?? '').trim();
    const requestDate = String(body.requestDate ?? '').trim();
    const startTime = String(body.startTime ?? '').trim();
    const endTime = String(body.endTime ?? '').trim();
    const reason = String(body.reason ?? '').trim();

    if (!permissionType || !requestDate || !startTime || !endTime || !reason) {
      return res.status(400).json({ error: 'Permission type, date, start/end times, and reason are required.' });
    }

    const [created] = await db
      .insert(permissionRequests)
      .values({
        employeeId: actor.id,
        permissionType,
        requestDate,
        startTime,
        endTime,
        reason,
        status: 'Pending',
      })
      .returning();

    if (actor.teamLeaderId) {
      await pushNotification({
        recipientEmployeeId: actor.teamLeaderId,
        title: 'Permission Request Received',
        message: `${actor.fullName} requested ${permissionType} on ${requestDate} (${startTime}–${endTime}).`,
        category: 'permission',
        relatedEntityType: 'permission',
        relatedEntityId: created.id,
      });
    }

    realtimeHub.broadcast('permission:updated', { entityId: created.id });
    return res.status(201).json({ permission: created });
  } catch (error) {
    console.error('Create permission error:', error);
    return res.status(500).json({ error: 'Failed to submit permission request.' });
  }
});

router.patch(
  '/permissions/:id/review',
  requireAuth,
  requireRoles('super_admin', 'admin_hr', 'team_leader'),
  async (req: AuthRequest, res) => {
    try {
      const actor = req.employee!;
      const id = Number(req.params.id);
      const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
      const reviewComment = String(req.body?.reviewComment ?? '').trim();

      const [existing] = await db
        .select()
        .from(permissionRequests)
        .where(eq(permissionRequests.id, id))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Permission request not found.' });
      if (existing.employeeId === actor.id) {
        return res.status(403).json({ error: 'Employees cannot approve their own permission requests.' });
      }

      const [updated] = await db
        .update(permissionRequests)
        .set({ status, reviewedById: actor.id, reviewComment, updatedAt: new Date() })
        .where(eq(permissionRequests.id, id))
        .returning();

      await pushNotification({
        recipientEmployeeId: existing.employeeId,
        title: `Permission ${status}`,
        message: `Your ${existing.permissionType} on ${existing.requestDate} has been ${status.toLowerCase()}.`,
        category: 'permission',
      });

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.roleSlug,
        action: `PERMISSION_${status.toUpperCase()}`,
        entityType: 'permission_request',
        entityId: id,
      });

      realtimeHub.broadcast('permission:updated', { entityId: id, targetEmployeeId: existing.employeeId });
      return res.json({ permission: updated });
    } catch (error) {
      console.error('Review permission error:', error);
      return res.status(500).json({ error: 'Failed to review permission request.' });
    }
  },
);

// ==================== UNIFIED INTERACTIVE CALENDAR ====================

router.get('/calendar', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actor = req.employee!;
    const monthParam = String(req.query.month ?? getIstDateString().slice(0, 7)); // YYYY-MM
    const scope = String(req.query.scope ?? (actor.roleSlug === 'staff' ? 'personal' : 'org'));
    const filterEmployeeId = req.query.employeeId ? Number(req.query.employeeId) : null;
    const filterTeamId = req.query.teamId ? Number(req.query.teamId) : null;
    const filterDepartment = String(req.query.department ?? '').trim();

    const allEmps = await db.select().from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e]));
    const allAtt = await db.select().from(attendance);
    const allLeaves = await db.select().from(leaveRequests);
    const allPerms = await db.select().from(permissionRequests);
    const allHolidays = await db.select().from(holidays);

    const ledTeamIds = actor.roleSlug === 'team_leader' ? await getLedTeamIds(actor) : [];
    const ledMemberIds = allEmps
      .filter((e) => e.teamId !== null && ledTeamIds.includes(e.teamId))
      .map((e) => e.id);

    const [yearNum, monthNum] = monthParam.split('-').map(Number);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
    const today = getIstDateString();

    const days = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const weekday = new Date(`${dateStr}T06:00:00+05:30`).toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'Asia/Kolkata',
      });
      // Every Sunday is a fixed weekly off
      const isWeeklyOff = isWeeklyOffDate(dateStr);
      const dayHolidays = allHolidays.filter(
        (h) =>
          h.holidayDate === dateStr &&
          (h.scope === 'Organisation' || h.targetTeamId === actor.teamId || actor.roleSlug === 'super_admin'),
      );

      let targetEmpId = actor.id;
      if ((actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr') && filterEmployeeId) {
        targetEmpId = filterEmployeeId;
      }

      const targetEmp = empMap.get(targetEmpId);
      const targetAddedDate = targetEmp?.createdAt
        ? getIstDateString(new Date(targetEmp.createdAt))
        : targetEmp?.dateOfJoining ?? today;
      const targetJoinDate = targetEmp?.dateOfJoining ?? targetAddedDate;

      // Never show attendance before the staff member was added / joined
      const isBeforeJoin = Boolean(targetJoinDate && dateStr < targetJoinDate);
      const empAtt = isBeforeJoin
        ? undefined
        : allAtt.find((a) => a.employeeId === targetEmpId && a.workDate === dateStr);
      const isBeforeAddedWithoutRecord =
        isBeforeJoin || (Boolean(targetAddedDate) && dateStr < targetAddedDate && !empAtt);

      const empLeave = isBeforeAddedWithoutRecord
        ? undefined
        : allLeaves.find(
            (l) =>
              l.employeeId === targetEmpId &&
              l.status === 'Approved' &&
              l.startDate <= dateStr &&
              l.endDate >= dateStr,
          );
      const empPerm = isBeforeAddedWithoutRecord
        ? undefined
        : allPerms.find(
            (p) => p.employeeId === targetEmpId && p.status === 'Approved' && p.requestDate === dateStr,
          );

      let primaryStatus = 'No Record';
      // Holidays and the Sunday weekly off are organisation-wide, so they show on every date
      if (dayHolidays.length > 0) primaryStatus = 'Holiday';
      else if (isWeeklyOff) primaryStatus = 'Weekly Off';
      else if (isBeforeAddedWithoutRecord) primaryStatus = 'No Record';
      else if (empLeave) primaryStatus = 'Approved Leave';
      else if (empPerm && !empAtt) primaryStatus = 'Permission';
      else if (empAtt) primaryStatus = resolveLiveAttendanceStatus(empAtt, targetEmp, today);
      else if (dateStr < today) primaryStatus = 'Absent';
      else primaryStatus = 'Future';

      // Team / Org entries for date sheet (sanitizing private leave reasons!)
      const visibleTeamLeaves = allLeaves
        .filter((l) => {
          if (l.status !== 'Approved' || l.startDate > dateStr || l.endDate < dateStr) return false;
          const e = empMap.get(l.employeeId);
          if (!e) return false;
          if (filterEmployeeId && e.id !== filterEmployeeId) return false;
          if (filterTeamId && e.teamId !== filterTeamId) return false;
          if (filterDepartment && e.department !== filterDepartment) return false;
          if (actor.roleSlug === 'staff') return e.id === actor.id || e.teamId === actor.teamId;
          if (actor.roleSlug === 'team_leader') return e.id === actor.id || ledMemberIds.includes(e.id);
          return true;
        })
        .map((l) => {
          const safe = sanitizeLeaveForViewer(l, {
            employeeId: actor.id,
            roleSlug: actor.roleSlug as RoleSlug,
            ledTeamMemberIds: ledMemberIds,
          });
          return {
            id: l.id,
            employeeName: empMap.get(l.employeeId)?.fullName ?? 'Staff',
            leaveType: l.leaveType,
            reason: safe.reason,
          };
        });

      const dayAttendanceSummary =
        scope === 'org' && (actor.roleSlug === 'super_admin' || actor.roleSlug === 'admin_hr' || actor.roleSlug === 'team_leader')
          ? allAtt
              .filter((a) => {
                if (a.workDate !== dateStr) return false;
                const e = empMap.get(a.employeeId);
                if (!e) return false;
                if (filterEmployeeId && e.id !== filterEmployeeId) return false;
                if (filterTeamId && e.teamId !== filterTeamId) return false;
                if (filterDepartment && e.department !== filterDepartment) return false;
                if (actor.roleSlug === 'team_leader') return e.id === actor.id || ledMemberIds.includes(e.id);
                return true;
              })
              .map((a) => ({
                employeeName: empMap.get(a.employeeId)?.fullName ?? 'Staff',
                employeeCode: empMap.get(a.employeeId)?.employeeId ?? '',
                status: resolveLiveAttendanceStatus(a, empMap.get(a.employeeId), today),
                totalWorkedMinutes: a.totalWorkedMinutes,
              }))
          : [];

      days.push({
        date: dateStr,
        day,
        weekday,
        primaryStatus,
        hasPermission: Boolean(empPerm),
        attendance: empAtt ?? null,
        permission: empPerm ?? null,
        holidays: dayHolidays,
        leaves: visibleTeamLeaves,
        teamAttendance: dayAttendanceSummary,
      });
    }

    return res.json({ month: monthParam, days });
  } catch (error) {
    console.error('Calendar error:', error);
    return res.status(500).json({ error: 'Failed to build calendar view.' });
  }
});

// ==================== REPORTS & EXPORT ====================

router.get('/reports/export', requireAuth, requireRoles('super_admin', 'admin_hr', 'team_leader'), async (req: AuthRequest, res) => {
  try {
    const type = String(req.query.type ?? 'employees');
    const format = String(req.query.format ?? 'json');

    let headers: string[] = [];
    let rows: Array<Array<string | number | null | undefined>> = [];

    if (type === 'employees') {
      const emps = await db.select().from(employees).orderBy(employees.employeeId);
      headers = ['Employee ID', 'Full Name', 'Email', 'Department', 'Designation', 'Role', 'Shift', 'Status', 'Joined'];
      rows = emps.map((e) => [
        e.employeeId,
        e.fullName,
        e.email,
        e.department,
        e.designation,
        e.roleSlug,
        `${e.shiftStartTime}-${e.shiftEndTime}`,
        e.status,
        e.dateOfJoining,
      ]);
    } else if (type === 'attendance') {
      const emps = await db.select().from(employees);
      const empMap = new Map(emps.map((e) => [e.id, e]));
      const att = await db.select().from(attendance).orderBy(desc(attendance.workDate));
      headers = ['Date', 'Employee ID', 'Name', 'Department', 'Status', 'Worked Minutes', 'Break Minutes'];
      rows = att.map((a) => [
        a.workDate,
        empMap.get(a.employeeId)?.employeeId ?? '',
        empMap.get(a.employeeId)?.fullName ?? '',
        empMap.get(a.employeeId)?.department ?? '',
        a.status,
        a.totalWorkedMinutes,
        a.breakMinutes,
      ]);
    } else if (type === 'tasks') {
      const emps = await db.select().from(employees);
      const empMap = new Map(emps.map((e) => [e.id, e]));
      const tks = await db.select().from(tasks).orderBy(desc(tasks.updatedAt));
      headers = ['Task ID', 'Title', 'Category', 'Priority', 'Status', 'Assignee', 'Due Date', 'Progress %'];
      rows = tks.map((t) => [
        t.taskCode,
        t.title,
        t.category,
        t.priority,
        t.status,
        t.assignedEmployeeId ? empMap.get(t.assignedEmployeeId)?.fullName ?? '' : 'Unassigned',
        t.dueDate,
        t.progressPercent,
      ]);
    } else if (type === 'leaves') {
      const emps = await db.select().from(employees);
      const empMap = new Map(emps.map((e) => [e.id, e]));
      const lvs = await db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt));
      headers = ['Employee ID', 'Name', 'Leave Type', 'Start Date', 'End Date', 'Duration', 'Status'];
      rows = lvs.map((l) => [
        empMap.get(l.employeeId)?.employeeId ?? '',
        empMap.get(l.employeeId)?.fullName ?? '',
        l.leaveType,
        l.startDate,
        l.endDate,
        l.durationType,
        l.status,
      ]);
    } else {
      const allTeams = await db.select().from(teams);
      const allEmps = await db.select().from(employees);
      const allTasks = await db.select().from(tasks);
      headers = ['Team', 'Department', 'Leader Code', 'Members', 'Total Tasks', 'Completed Tasks'];
      rows = allTeams.map((t) => [
        t.name,
        t.department,
        t.teamLeaderEmployeeCode ?? '',
        allEmps.filter((e) => e.teamId === t.id).length,
        allTasks.filter((tk) => tk.assignedTeamId === t.id).length,
        allTasks.filter((tk) => tk.assignedTeamId === t.id && tk.status === 'Completed').length,
      ]);
    }

    if (format === 'csv' || format === 'excel') {
      const csv = generateCsvContent(headers, rows);
      const ext = format === 'excel' ? 'xls' : 'csv';
      res.setHeader('Content-Type', format === 'excel' ? 'application/vnd.ms-excel' : 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sht-${type}-report.${ext}"`);
      return res.send(csv);
    }

    return res.json({ type, headers, rows, generatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Export report error:', error);
    return res.status(500).json({ error: 'Failed to generate report.' });
  }
});

export default router;
