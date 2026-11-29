// Pure workforce business rules, timezone math (Asia/Kolkata), RBAC checks, CSV parsing/export

export const ORG_TIMEZONE = 'Asia/Kolkata';

export type RoleSlug = 'super_admin' | 'admin_hr' | 'team_leader' | 'staff';

export type AttendanceStatus =
  | 'Present'
  | 'Partial'
  | 'Late'
  | 'Half Day'
  | 'Absent'
  | 'On Leave'
  | 'Holiday'
  | 'Weekly Off'
  | 'Incomplete Punch';

export type TaskStatus =
  | 'Assigned'
  | 'Accepted'
  | 'In Progress'
  | 'On Hold'
  | 'Submitted for Review'
  | 'Revision Required'
  | 'Completed'
  | 'Cancelled'
  | 'Overdue';

export function getIstDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ORG_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getIstTimeHHMM(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: ORG_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(date); // HH:MM
}

export function formatIstClock(iso: string | Date | null | undefined): string {
  if (!iso) return '--:--';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ORG_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

/** Every Sunday is a fixed weekly off for the whole organisation. */
export const FIXED_WEEKLY_OFF_DAYS = ['Sunday'] as const;

/** Weekday name (e.g. 'Sunday') of a YYYY-MM-DD date in IST. */
export function getIstWeekdayName(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00+05:30`).toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: ORG_TIMEZONE,
  });
}

export function isWeeklyOffDate(dateStr: string): boolean {
  return (FIXED_WEEKLY_OFF_DAYS as readonly string[]).includes(getIstWeekdayName(dateStr));
}

/** The weekly-off dates (YYYY-MM-DD) from `fromDate` (inclusive) through the next `days` days. */
export function listUpcomingWeeklyOffDates(fromDate: string, days: number): string[] {
  const result: string[] = [];
  const start = new Date(`${fromDate}T12:00:00Z`);
  for (let i = 0; i <= days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    if (isWeeklyOffDate(dateStr)) result.push(dateStr);
  }
  return result;
}

export function parseTimeToMinutes(hhmm: string): number {
  const parts = hhmm.trim().split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  return h * 60 + m;
}

export function calculateWorkedMinutes(
  punchInAt: Date | string,
  punchOutAt: Date | string,
  breakMinutes: number = 0,
): number {
  const start = typeof punchInAt === 'string' ? new Date(punchInAt) : punchInAt;
  const end = typeof punchOutAt === 'string' ? new Date(punchOutAt) : punchOutAt;
  const diffMin = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 60000));
  if (diffMin <= breakMinutes && diffMin < 180) {
    // Do not subtract full lunch break for very short sessions (< 3 hours)
    return diffMin;
  }
  return Math.max(0, diffMin - Math.max(0, breakMinutes));
}

/**
 * Target-time attendance rule:
 * - Worked time reached the employee's daily target -> 'Present' (full day, green)
 * - Punched out before reaching the target           -> 'Partial' (dark blue)
 * - Still punched in and target not yet reached      -> 'Partial' until the target is reached
 */
export function computeAttendanceStatus(params: {
  totalWorkedMinutes: number;
  targetWorkMinutes: number;
}): AttendanceStatus {
  const target = Math.max(1, params.targetWorkMinutes);
  return params.totalWorkedMinutes >= target ? 'Present' : 'Partial';
}

/** Daily target work time in minutes for an employee (falls back to 8h). */
export function getTargetWorkMinutes(emp: { dailyWorkingHours?: number | null }): number {
  const hours = Number(emp.dailyWorkingHours);
  return (Number.isFinite(hours) && hours > 0 ? hours : 8) * 60;
}

export const SHUTDOWN_LOGIN_MESSAGE = 'Your role has been completed in the organization.';

/**
 * Returns true for tracked workforce candidates (staff, team leaders, HR admins)
 * and false for the root Super Admin account so a clean workspace starts at 0 candidates
 * and 0 attendance metrics.
 */
export function isWorkforceCandidate(emp: { roleSlug: string }): boolean {
  return emp.roleSlug !== 'super_admin';
}

/**
 * Unified single-way login channel routing:
 * Admin / HR / Team Leader roles open the Web Admin Dashboard, while Staff open the Mobile Workspace.
 */
export function resolveLoginChannel(roleSlug: string): 'web' | 'mobile' {
  if (roleSlug === 'super_admin' || roleSlug === 'admin_hr' || roleSlug === 'team_leader') {
    return 'web';
  }
  return 'mobile';
}

export function isBeforeStaffAdded(
  workDate: string,
  staffAddedDate?: string | null,
  dateOfJoining?: string | null,
): boolean {
  if (dateOfJoining && workDate < dateOfJoining) {
    return true;
  }
  if (staffAddedDate && workDate < staffAddedDate) {
    return true;
  }
  return false;
}

export function evaluateAbsenceRule(params: {
  workDate: string;
  todayIstDate: string;
  currentIstHHMM: string;
  absenceDeadlineHHMM: string;
  hasAttendanceRecord: boolean;
  isHoliday: boolean;
  isWeeklyOff: boolean;
  isOnApprovedLeave: boolean;
  staffAddedDate?: string | null;
  dateOfJoining?: string | null;
}): AttendanceStatus | 'Pending' | 'No Record' {
  if (
    !params.hasAttendanceRecord &&
    isBeforeStaffAdded(params.workDate, params.staffAddedDate, params.dateOfJoining)
  ) {
    return 'No Record';
  }
  if (params.isHoliday) return 'Holiday';
  if (params.isWeeklyOff) return 'Weekly Off';
  if (params.isOnApprovedLeave) return 'On Leave';
  if (params.hasAttendanceRecord) return 'Present';

  if (params.workDate > params.todayIstDate) {
    return 'Pending';
  }
  if (params.workDate === params.todayIstDate) {
    const nowMin = parseTimeToMinutes(params.currentIstHHMM);
    const deadlineMin = parseTimeToMinutes(params.absenceDeadlineHHMM);
    // Never mark absent before the configured attendance deadline
    return nowMin >= deadlineMin ? 'Absent' : 'Pending';
  }
  return 'Absent';
}

export interface NotPunchedInCandidateSummary {
  id: number;
  employeeId: string;
  fullName: string;
  designation: string;
  department: string;
  teamId: number | null;
  teamName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  mobileMasked: string;
  attendanceState: 'Pending' | 'Absent';
}

/**
 * Computes active workforce candidates who have not punched in yet for today (IST),
 * excluding root Super Admin, inactive/shutdown staff, staff added after today,
 * staff already punched in / on approved leave, and organisation holidays.
 */
export function computeNotPunchedInCandidates(params: {
  employees: Array<{
    id: number;
    employeeId: string;
    fullName: string;
    designation: string;
    department: string;
    roleSlug: string;
    teamId: number | null;
    shiftStartTime: string;
    shiftEndTime: string;
    mobileMasked: string;
    status: string;
    dateOfJoining?: string | null;
    createdAt?: Date | string | null;
  }>;
  todayIstDate: string;
  currentIstHHMM: string;
  absenceDeadlineHHMM: string;
  todayAttendanceByEmpId: Map<
    number,
    { status: string; firstPunchInAt?: Date | string | null }
  >;
  activeSessionEmpIds: Set<number>;
  approvedLeaveEmpIds: Set<number>;
  isTodayHoliday: boolean;
  teamNameById?: Map<number, string>;
}): NotPunchedInCandidateSummary[] {
  if (params.isTodayHoliday) return [];

  const result: NotPunchedInCandidateSummary[] = [];
  for (const emp of params.employees) {
    if (!isWorkforceCandidate(emp)) continue;
    if (emp.status === 'Inactive' || emp.status === 'Shutdown') continue;
    if (params.activeSessionEmpIds.has(emp.id)) continue;
    if (params.approvedLeaveEmpIds.has(emp.id)) continue;

    const addedDate = emp.createdAt
      ? getIstDateString(typeof emp.createdAt === 'string' ? new Date(emp.createdAt) : emp.createdAt)
      : emp.dateOfJoining;
    const rec = params.todayAttendanceByEmpId.get(emp.id);

    // Already punched in or marked on leave / holiday / weekly off
    if (
      rec &&
      (Boolean(rec.firstPunchInAt) ||
        ['Present', 'Partial', 'Late', 'Half Day', 'On Leave', 'Holiday', 'Weekly Off'].includes(rec.status))
    ) {
      continue;
    }

    const evalRes = evaluateAbsenceRule({
      workDate: params.todayIstDate,
      todayIstDate: params.todayIstDate,
      currentIstHHMM: params.currentIstHHMM,
      absenceDeadlineHHMM: params.absenceDeadlineHHMM,
      hasAttendanceRecord: false,
      isHoliday: false,
      isWeeklyOff: false,
      isOnApprovedLeave: false,
      staffAddedDate: addedDate,
      dateOfJoining: emp.dateOfJoining,
    });

    if (evalRes === 'Pending' || evalRes === 'Absent') {
      result.push({
        id: emp.id,
        employeeId: emp.employeeId,
        fullName: emp.fullName,
        designation: emp.designation,
        department: emp.department,
        teamId: emp.teamId,
        teamName: (emp.teamId ? params.teamNameById?.get(emp.teamId) : null) ?? 'Unassigned',
        shiftStartTime: emp.shiftStartTime,
        shiftEndTime: emp.shiftEndTime,
        mobileMasked: emp.mobileMasked,
        attendanceState: rec?.status === 'Absent' ? 'Absent' : evalRes,
      });
    }
  }

  return result;
}

export function canActorApproveLeave(params: {
  actorRole: RoleSlug;
  actorEmployeeId: number;
  requesterEmployeeId: number;
  requesterTeamLeaderId: number | null;
  hierarchy: string;
}): { allowed: boolean; mode: 'final' | 'recommend' | 'denied'; reason?: string } {
  if (params.actorEmployeeId === params.requesterEmployeeId) {
    return {
      allowed: false,
      mode: 'denied',
      reason: 'Employees cannot approve or reject their own leave requests.',
    };
  }
  if (params.actorRole === 'super_admin' || params.actorRole === 'admin_hr') {
    return { allowed: true, mode: 'final' };
  }
  if (params.actorRole === 'team_leader') {
    if (params.requesterTeamLeaderId !== params.actorEmployeeId) {
      return {
        allowed: false,
        mode: 'denied',
        reason: 'Team leaders can only review requests from their assigned team members.',
      };
    }
    if (params.hierarchy === 'team_leader_final') {
      return { allowed: true, mode: 'final' };
    }
    if (params.hierarchy === 'admin_only') {
      return {
        allowed: false,
        mode: 'denied',
        reason: 'Organisation settings require Admin/HR approval for leave requests.',
      };
    }
    return { allowed: true, mode: 'recommend' };
  }
  return {
    allowed: false,
    mode: 'denied',
    reason: 'Insufficient permissions to review leave requests.',
  };
}

export function validateTaskTransition(params: {
  currentStatus: TaskStatus;
  nextStatus: TaskStatus;
  actorRole: RoleSlug;
  requiresReview: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.actorRole === 'super_admin' || params.actorRole === 'admin_hr') {
    return { allowed: true };
  }
  if (params.actorRole === 'team_leader') {
    return { allowed: true };
  }
  // Staff rules: cannot directly mark Completed or Cancelled when review is required
  if (params.nextStatus === 'Completed' && params.requiresReview) {
    return {
      allowed: false,
      reason: 'Tasks requiring review must be submitted for review instead of directly marked completed.',
    };
  }
  if (params.nextStatus === 'Cancelled') {
    return {
      allowed: false,
      reason: 'Only administrators or team leaders can cancel tasks.',
    };
  }
  return { allowed: true };
}

export function sanitizeLeaveForViewer<
  T extends { employeeId: number; reason: string; contactDuringLeave?: string | null },
>(
  leave: T,
  viewer: { employeeId: number; roleSlug: RoleSlug; ledTeamMemberIds?: number[] },
): T {
  const isOwner = leave.employeeId === viewer.employeeId;
  const isAdmin = viewer.roleSlug === 'super_admin' || viewer.roleSlug === 'admin_hr';
  const isTheirLeader =
    viewer.roleSlug === 'team_leader' &&
    Array.isArray(viewer.ledTeamMemberIds) &&
    viewer.ledTeamMemberIds.includes(leave.employeeId);

  if (isOwner || isAdmin || isTheirLeader) {
    return leave;
  }
  return {
    ...leave,
    reason: 'Private (Approved Leave)',
    contactDuringLeave: '',
  };
}

export function maskMobileNumber(rawMobile: string): string {
  const digits = rawMobile.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  const last4 = digits.slice(-4);
  return `+91 ••••••${last4}`;
}

export function normalizeMobile(rawMobile: string): string {
  const digits = rawMobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export interface CsvEmployeeRow {
  fullName: string;
  employeeId: string;
  email: string;
  mobile: string;
  designation: string;
  department: string;
  roleSlug: RoleSlug;
  shiftStartTime: string;
  shiftEndTime: string;
}

export function parseCsvEmployees(csvText: string): { rows: CsvEmployeeRow[]; errors: string[] } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { rows: [], errors: ['CSV must include a header row and at least one employee row.'] };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const rows: CsvEmployeeRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const get = (key: string) => {
      const idx = headers.indexOf(key);
      return idx >= 0 ? (cols[idx] ?? '') : '';
    };

    const fullName = get('fullname') || get('full_name') || get('name');
    const employeeId = (get('employeeid') || get('employee_id') || get('id')).toUpperCase();
    const email = get('email').toLowerCase();
    const mobile = normalizeMobile(get('mobile') || get('phone'));
    const designation = get('designation') || 'Associate Engineer';
    const department = get('department') || 'Engineering';
    const rawRole = (get('role') || get('roleslug') || 'staff').toLowerCase();
    const roleSlug: RoleSlug =
      rawRole === 'super_admin' || rawRole === 'admin_hr' || rawRole === 'team_leader'
        ? rawRole
        : 'staff';
    const shiftStartTime = get('shiftstart') || get('shift_start_time') || '09:30';
    const shiftEndTime = get('shiftend') || get('shift_end_time') || '18:30';

    if (!fullName || !employeeId || !email || mobile.length < 10) {
      errors.push(`Row ${i + 1}: Missing required fullName, employeeId, email, or valid 10-digit mobile.`);
      continue;
    }

    rows.push({
      fullName,
      employeeId,
      email,
      mobile,
      designation,
      department,
      roleSlug,
      shiftStartTime,
      shiftEndTime,
    });
  }

  return { rows, errors };
}

export function generateCsvContent(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const escapeCell = (val: string | number | null | undefined) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
}

export function formatDurationMinutes(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
