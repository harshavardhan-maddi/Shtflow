import type { RoleSlug } from '../utils/workforce';

export interface Employee {
  id: number;
  firebaseUid?: string | null;
  employeeId: string;
  fullName: string;
  email: string;
  mobileMasked: string;
  avatarUrl?: string | null;
  designation: string;
  department: string;
  roleId?: number | null;
  roleSlug: RoleSlug;
  teamId?: number | null;
  teamName?: string;
  teamLeaderId?: number | null;
  dateOfJoining: string;
  employmentType: string;
  dailyWorkingHours: number;
  weeklyWorkingDays: number;
  shiftStartTime: string;
  shiftEndTime: string;
  breakDurationMinutes: number;
  status: string;
  mobileAccessEnabled: boolean;
  consentAccepted: boolean;
  consentVersion?: string | null;
  consentAcceptedAt?: string | null;
  shutdownAt?: string | null;
  shutdownDate?: string | null;
  shutdownReason?: string | null;
  previousRoleSlug?: string | null;
  previousDesignation?: string | null;
  retrievedAt?: string | null;
  retrievedDate?: string | null;
  retrievedReason?: string | null;
  retrievalMode?: string | null;
  lifecycleHistoryJson?: string | null;
  createdAt?: string | null;
}

export interface RoleItem {
  id: number;
  name: string;
  slug: RoleSlug;
  description: string;
  permissions: string[];
  isSystem: boolean;
}

export interface TeamItem {
  id: number;
  name: string;
  description: string;
  department: string;
  teamLeaderEmployeeCode?: string | null;
  leader?: Employee | null;
  members: Array<{
    id: number;
    teamId: number;
    employeeId: number;
    roleInTeam: string;
    employee: Employee;
  }>;
  memberCount: number;
}

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  employeeName?: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
  workDate: string;
  status: string;
  firstPunchInAt?: string | null;
  lastPunchOutAt?: string | null;
  totalWorkedMinutes: number;
  breakMinutes: number;
  notes?: string | null;
  isCurrentlyWorking?: boolean;
}

export interface TodayAttendancePayload {
  workDate: string;
  serverNowIso: string;
  shiftStartTime: string;
  shiftEndTime: string;
  dailyWorkingHours: number;
  breakDurationMinutes: number;
  attendance: AttendanceRecord | null;
  activeSession: {
    id: number;
    punchInAt: string;
    isActive: boolean;
    source: string;
  } | null;
  state: 'NOT_PUNCHED_IN' | 'PUNCHED_IN' | 'COMPLETED';
}

export interface AttendanceCorrection {
  id: number;
  employeeId: number;
  employeeName?: string;
  employeeCode?: string;
  workDate: string;
  requestedPunchIn: string;
  requestedPunchOut: string;
  reason: string;
  status: string;
  reviewComment?: string | null;
  createdAt: string;
}

export interface SubtaskItem {
  id: number;
  taskId: number;
  title: string;
  assignedEmployeeId?: number | null;
  isCompleted: boolean;
  dueDate?: string | null;
}

export interface TaskUpdateItem {
  id: number;
  taskId: number;
  employeeId: number;
  authorName: string;
  authorCode: string;
  updateType: string;
  progressPercent: number;
  workCompleted?: string | null;
  workRemaining?: string | null;
  challengesFaced?: string | null;
  comment?: string | null;
  createdAt: string;
}

export interface TaskItem {
  id: number;
  taskCode: string;
  title: string;
  description: string;
  category: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: string;
  assignedEmployeeId?: number | null;
  assignedTeamId?: number | null;
  assignedTeamLeaderId?: number | null;
  assigneeName: string;
  assigneeCode: string;
  teamName: string;
  teamLeaderName: string;
  startDate: string;
  dueDate: string;
  estimatedHours: number;
  progressPercent: number;
  requiresReview: boolean;
  instructions?: string | null;
  expectedDeliverables?: string | null;
  referenceLinks: string[];
  attachments: string[];
  subtasks: SubtaskItem[];
  updates: TaskUpdateItem[];
}

export interface DailyReportItem {
  id: number;
  reportDate: string;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  department: string;
  taskId?: number | null;
  taskCode: string;
  taskTitle: string;
  workCompleted: string;
  progressPercent: number;
  workRemaining?: string | null;
  challenges?: string | null;
  nextDayPlan?: string | null;
  reviewStatus: string;
  reviewerName?: string;
  reviewComment?: string | null;
  createdAt: string;
}

export interface LeaveRequestItem {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  department: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  durationType: string;
  reason: string;
  supportingDocName?: string | null;
  contactDuringLeave?: string | null;
  status: string;
  teamLeaderDecision?: string | null;
  teamLeaderComment?: string | null;
  finalComment?: string | null;
  createdAt: string;
}

export interface PermissionRequestItem {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  permissionType: string;
  requestDate: string;
  startTime: string;
  endTime: string;
  reason: string;
  status: string;
  reviewComment?: string | null;
  createdAt: string;
}

export interface HolidayItem {
  id: number;
  name: string;
  holidayDate: string;
  description?: string | null;
  category: string;
  scope: string;
  targetTeamId?: number | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  body: string;
  audience: string;
  priority: string;
  createdAt: string;
}

export interface CalendarDayItem {
  date: string;
  day: number;
  weekday: string;
  primaryStatus: string;
  hasPermission: boolean;
  attendance: AttendanceRecord | null;
  permission: PermissionRequestItem | null;
  holidays: HolidayItem[];
  leaves: Array<{ id: number; employeeName: string; leaveType: string; reason: string }>;
  teamAttendance: Array<{
    employeeName: string;
    employeeCode: string;
    status: string;
    totalWorkedMinutes: number;
  }>;
}

export interface AuditLogItem {
  id: number;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  detailsJson: string;
  createdAt: string;
}

export interface OrganisationSettings {
  id: number;
  orgName: string;
  productName: string;
  tagline: string;
  timezone: string;
  defaultShiftStart: string;
  defaultShiftEnd: string;
  gracePeriodMinutes: number;
  absenceDeadlineTime: string;
  halfDayThresholdHours: number;
  defaultBreakMinutes: number;
  weeklyOffDaysJson: string;
  leaveApprovalHierarchy: string;
  policyVersion: string;
  retentionDays: number;
}

export interface NotPunchedInCandidate {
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

export interface OverviewPayload {
  today: string;
  viewerRole: RoleSlug;
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    presentToday: number;
    lateToday: number;
    absentToday: number;
    onLeaveToday: number;
    notPunchedYet: number;
    currentlyWorking: number;
    totalActiveTasks: number;
    completedTasks: number;
    overdueTasks: number;
    pendingLeaves: number;
    pendingPermissions: number;
    pendingCorrections: number;
    todayReportsSubmitted: number;
  };
  notPunchedInCandidates: NotPunchedInCandidate[];
  attendanceTrend: Array<{
    date: string;
    present: number;
    late: number;
    onLeave: number;
    absent: number;
  }>;
  taskBreakdown: Array<{ status: string; count: number }>;
  teamPerformance: Array<{
    teamId: number;
    name: string;
    shortName: string;
    memberCount: number;
    totalTasks: number;
    completedTasks: number;
    avgProgress: number;
  }>;
  recentRequests: Array<{
    id: number;
    type: string;
    employeeName: string;
    employeeCode: string;
    startDate: string;
    endDate: string;
    status: string;
  }>;
  upcomingHolidays: HolidayItem[];
}

export interface SessionContextPayload {
  employee: Employee;
  team: { id: number; name: string; department: string } | null;
  teamLeader: { id: number; fullName: string; employeeId: string; designation: string } | null;
  permissions: string[];
  settings: OrganisationSettings;
  consents: Record<string, { accepted: boolean; policyVersion: string; recordedAt: string }>;
  requiresConsent: boolean;
}
