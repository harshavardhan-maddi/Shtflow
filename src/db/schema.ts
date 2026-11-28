import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Roles & Permissions
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(), // 'super_admin' | 'admin_hr' | 'team_leader' | 'staff'
  description: text('description').notNull(),
  permissionsJson: text('permissions_json').notNull(), // JSON array of permission strings
  isSystem: boolean('is_system').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Teams
export const teams = pgTable('teams', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  department: text('department').notNull(),
  teamLeaderEmployeeCode: text('team_leader_employee_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Employees
export const employees = pgTable(
  'employees',
  {
    id: serial('id').primaryKey(),
    firebaseUid: text('firebase_uid').unique(),
    employeeId: text('employee_id').notNull().unique(), // e.g., SHT-1001
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    mobileHash: text('mobile_hash').notNull(),
    mobileSalt: text('mobile_salt').notNull(),
    mobileMasked: text('mobile_masked').notNull(),
    avatarUrl: text('avatar_url').default(''),
    designation: text('designation').notNull(),
    department: text('department').notNull(),
    roleId: integer('role_id').references(() => roles.id),
    roleSlug: text('role_slug').notNull().default('staff'), // super_admin | admin_hr | team_leader | staff
    teamId: integer('team_id').references(() => teams.id),
    teamLeaderId: integer('team_leader_id'),
    dateOfJoining: text('date_of_joining').notNull(), // YYYY-MM-DD
    employmentType: text('employment_type').notNull().default('Full-Time'),
    dailyWorkingHours: integer('daily_working_hours').notNull().default(8),
    weeklyWorkingDays: integer('weekly_working_days').notNull().default(5),
    shiftStartTime: text('shift_start_time').notNull().default('09:30'),
    shiftEndTime: text('shift_end_time').notNull().default('18:30'),
    breakDurationMinutes: integer('break_duration_minutes').notNull().default(60),
    status: text('status').notNull().default('Active'), // Active | Inactive | On Leave | Shutdown
    mobileAccessEnabled: boolean('mobile_access_enabled').notNull().default(true),
    consentAccepted: boolean('consent_accepted').notNull().default(false),
    consentVersion: text('consent_version').default(''),
    consentAcceptedAt: timestamp('consent_accepted_at'),
    shutdownAt: timestamp('shutdown_at'),
    shutdownDate: text('shutdown_date').default(''),
    shutdownReason: text('shutdown_reason').default(''),
    previousRoleSlug: text('previous_role_slug').default(''),
    previousDesignation: text('previous_designation').default(''),
    retrievedAt: timestamp('retrieved_at'),
    retrievedDate: text('retrieved_date').default(''),
    retrievedReason: text('retrieved_reason').default(''),
    retrievalMode: text('retrieval_mode').default(''), // past_role | new_role
    lifecycleHistoryJson: text('lifecycle_history_json').default('[]'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_employees_team').on(table.teamId),
    index('idx_employees_role').on(table.roleSlug),
    index('idx_employees_department').on(table.department),
  ],
);

// 4. Team Members
export const teamMembers = pgTable(
  'team_members',
  {
    id: serial('id').primaryKey(),
    teamId: integer('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    roleInTeam: text('role_in_team').notNull().default('Member'), // Leader | Member
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_team_members_team_emp').on(table.teamId, table.employeeId),
  ],
);

// 5. Attendance (Daily Aggregate per Employee per IST Date)
export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    workDate: text('work_date').notNull(), // YYYY-MM-DD in Asia/Kolkata
    status: text('status').notNull().default('Present'), // Present | Late | Half Day | Absent | On Leave | Holiday | Weekly Off | Incomplete Punch
    firstPunchInAt: timestamp('first_punch_in_at'),
    lastPunchOutAt: timestamp('last_punch_out_at'),
    totalWorkedMinutes: integer('total_worked_minutes').notNull().default(0),
    breakMinutes: integer('break_minutes').notNull().default(0),
    notes: text('notes').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_attendance_emp_date').on(table.employeeId, table.workDate),
    index('idx_attendance_date').on(table.workDate),
  ],
);

// 6. Attendance Sessions (Server-timestamped punch pairs)
export const attendanceSessions = pgTable(
  'attendance_sessions',
  {
    id: serial('id').primaryKey(),
    attendanceId: integer('attendance_id')
      .references(() => attendance.id, { onDelete: 'cascade' })
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    punchInAt: timestamp('punch_in_at').notNull(),
    punchOutAt: timestamp('punch_out_at'),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    breakMinutes: integer('break_minutes').notNull().default(0),
    source: text('source').notNull().default('Mobile'),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [index('idx_att_sessions_emp_active').on(table.employeeId, table.isActive)],
);

// 7. Attendance Correction Requests
export const attendanceCorrections = pgTable('attendance_corrections', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  workDate: text('work_date').notNull(),
  requestedPunchIn: text('requested_punch_in').notNull(),
  requestedPunchOut: text('requested_punch_out').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('Pending'), // Pending | Approved | Rejected
  reviewedById: integer('reviewed_by_id').references(() => employees.id),
  reviewComment: text('review_comment').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

// 8. Tasks
export const tasks = pgTable(
  'tasks',
  {
    id: serial('id').primaryKey(),
    taskCode: text('task_code').notNull().unique(), // SHT-TSK-1001
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull().default('Engineering'),
    priority: text('priority').notNull().default('Medium'), // Critical | High | Medium | Low
    status: text('status').notNull().default('Assigned'), // Assigned | Accepted | In Progress | On Hold | Submitted for Review | Revision Required | Completed | Cancelled | Overdue
    assignedEmployeeId: integer('assigned_employee_id').references(() => employees.id),
    assignedTeamId: integer('assigned_team_id').references(() => teams.id),
    assignedTeamLeaderId: integer('assigned_team_leader_id').references(() => employees.id),
    createdById: integer('created_by_id').references(() => employees.id),
    startDate: text('start_date').notNull(),
    dueDate: text('due_date').notNull(),
    estimatedHours: integer('estimated_hours').notNull().default(8),
    progressPercent: integer('progress_percent').notNull().default(0),
    requiresReview: boolean('requires_review').notNull().default(true),
    instructions: text('instructions').default(''),
    expectedDeliverables: text('expected_deliverables').default(''),
    referenceLinksJson: text('reference_links_json').default('[]'),
    attachmentsJson: text('attachments_json').default('[]'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_tasks_assignee').on(table.assignedEmployeeId),
    index('idx_tasks_team').on(table.assignedTeamId),
    index('idx_tasks_status').on(table.status),
  ],
);

// 9. Subtasks
export const subtasks = pgTable('subtasks', {
  id: serial('id').primaryKey(),
  taskId: integer('task_id')
    .references(() => tasks.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  assignedEmployeeId: integer('assigned_employee_id').references(() => employees.id),
  isCompleted: boolean('is_completed').notNull().default(false),
  dueDate: text('due_date').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Task Updates / Timeline
export const taskUpdates = pgTable(
  'task_updates',
  {
    id: serial('id').primaryKey(),
    taskId: integer('task_id')
      .references(() => tasks.id, { onDelete: 'cascade' })
      .notNull(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    updateType: text('update_type').notNull().default('progress'), // progress | comment | blocker | clarification | review | status
    progressPercent: integer('progress_percent').notNull().default(0),
    workCompleted: text('work_completed').default(''),
    workRemaining: text('work_remaining').default(''),
    challengesFaced: text('challenges_faced').default(''),
    comment: text('comment').default(''),
    attachmentsJson: text('attachments_json').default('[]'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_task_updates_task').on(table.taskId)],
);

// 11. Daily Work Reports
export const dailyReports = pgTable(
  'daily_reports',
  {
    id: serial('id').primaryKey(),
    reportDate: text('report_date').notNull(), // YYYY-MM-DD
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    taskId: integer('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    workCompleted: text('work_completed').notNull(),
    progressPercent: integer('progress_percent').notNull().default(0),
    workRemaining: text('work_remaining').default(''),
    challenges: text('challenges').default(''),
    nextDayPlan: text('next_day_plan').default(''),
    attachmentsJson: text('attachments_json').default('[]'),
    reviewStatus: text('review_status').notNull().default('Pending'), // Pending | Reviewed | Correction Requested
    reviewedById: integer('reviewed_by_id').references(() => employees.id),
    reviewComment: text('review_comment').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_daily_reports_date').on(table.reportDate),
    index('idx_daily_reports_emp').on(table.employeeId),
  ],
);

// 12. Leave Requests
export const leaveRequests = pgTable(
  'leave_requests',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    leaveType: text('leave_type').notNull(), // Casual Leave | Sick Leave | Personal Leave | Emergency Leave | Official Leave | Half-Day Leave | Unpaid Leave
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    durationType: text('duration_type').notNull().default('Full Day'), // Full Day | Half Day
    reason: text('reason').notNull(),
    supportingDocName: text('supporting_doc_name').default(''),
    contactDuringLeave: text('contact_during_leave').default(''),
    status: text('status').notNull().default('Pending'), // Pending | Under Review | Approved | Rejected | Cancelled
    teamLeaderDecision: text('team_leader_decision').default('Pending'), // Pending | Recommended | Rejected
    teamLeaderComment: text('team_leader_comment').default(''),
    teamLeaderReviewedById: integer('team_leader_reviewed_by_id').references(() => employees.id),
    finalDecisionById: integer('final_decision_by_id').references(() => employees.id),
    finalComment: text('final_comment').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_leave_emp').on(table.employeeId),
    index('idx_leave_status').on(table.status),
  ],
);

// 13. Permission Requests
export const permissionRequests = pgTable(
  'permission_requests',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    permissionType: text('permission_type').notNull(), // Late Arrival Permission | Early Departure Permission | Short Break Permission | Personal Work Permission | Other Permission
    requestDate: text('request_date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('Pending'), // Pending | Under Review | Approved | Rejected | Cancelled
    reviewedById: integer('reviewed_by_id').references(() => employees.id),
    reviewComment: text('review_comment').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_perm_emp').on(table.employeeId)],
);

// 14. Holidays
export const holidays = pgTable(
  'holidays',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    holidayDate: text('holiday_date').notNull(), // YYYY-MM-DD
    description: text('description').default(''),
    category: text('category').notNull().default('Organisation Holidays'), // National Holidays | State Holidays | Festival Holidays | Organisation Holidays | Special Holidays
    scope: text('scope').notNull().default('Organisation'), // Organisation | Team
    targetTeamId: integer('target_team_id').references(() => teams.id, { onDelete: 'set null' }),
    createdById: integer('created_by_id').references(() => employees.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_holidays_date').on(table.holidayDate)],
);

// 15. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientEmployeeId: integer('recipient_employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull().default('announcement'), // task | attendance | leave | permission | holiday | announcement | report
    relatedEntityType: text('related_entity_type').default(''),
    relatedEntityId: integer('related_entity_id'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notif_recipient').on(table.recipientEmployeeId, table.isRead)],
);

// 16. Announcements
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  audience: text('audience').notNull().default('All'), // All | Team | Admins
  targetTeamId: integer('target_team_id').references(() => teams.id, { onDelete: 'set null' }),
  priority: text('priority').notNull().default('Normal'), // Normal | High
  createdById: integer('created_by_id').references(() => employees.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Consent Records
export const consentRecords = pgTable(
  'consent_records',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    policyVersion: text('policy_version').notNull(),
    consentCategory: text('consent_category').notNull(), // terms_and_conditions | privacy_policy | necessary_cookies | analytics_cookies | marketing_cookies
    accepted: boolean('accepted').notNull(),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('idx_consent_emp').on(table.employeeId)],
);

// 18. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorEmployeeId: integer('actor_employee_id').references(() => employees.id, {
      onDelete: 'set null',
    }),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').default(''),
    detailsJson: text('details_json').default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_created').on(table.createdAt)],
);

// 19. Organisation Settings
export const organisationSettings = pgTable('organisation_settings', {
  id: serial('id').primaryKey(),
  orgName: text('org_name').notNull().default('Sakith Harvan Technologies'),
  productName: text('product_name').notNull().default('SHT Workspace'),
  tagline: text('tagline').notNull().default('One Workspace. Every Task. One Team.'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  defaultShiftStart: text('default_shift_start').notNull().default('09:30'),
  defaultShiftEnd: text('default_shift_end').notNull().default('18:30'),
  gracePeriodMinutes: integer('grace_period_minutes').notNull().default(15),
  absenceDeadlineTime: text('absence_deadline_time').notNull().default('13:00'),
  halfDayThresholdHours: integer('half_day_threshold_hours').notNull().default(4),
  defaultBreakMinutes: integer('default_break_minutes').notNull().default(60),
  weeklyOffDaysJson: text('weekly_off_days_json').notNull().default('["Saturday","Sunday"]'),
  leaveApprovalHierarchy: text('leave_approval_hierarchy')
    .notNull()
    .default('team_leader_then_admin'), // team_leader_then_admin | admin_only | team_leader_final
  policyVersion: text('policy_version').notNull().default('2026.1'),
  retentionDays: integer('retention_days').notNull().default(1825),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 20. OTP Challenges & Staff Sessions
export const otpChallenges = pgTable('otp_challenges', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  codeHash: text('code_hash').notNull(),
  codeSalt: text('code_salt').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  employeeId: integer('employee_id')
    .references(() => employees.id, { onDelete: 'cascade' })
    .notNull(),
  channel: text('channel').notNull().default('mobile'), // mobile | web
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const employeesRelations = relations(employees, ({ one, many }) => ({
  role: one(roles, {
    fields: [employees.roleId],
    references: [roles.id],
  }),
  team: one(teams, {
    fields: [employees.teamId],
    references: [teams.id],
  }),
  attendanceRecords: many(attendance),
  tasksAssigned: many(tasks),
  dailyReports: many(dailyReports),
  leaveRequests: many(leaveRequests),
  permissionRequests: many(permissionRequests),
  notifications: many(notifications),
  consentRecords: many(consentRecords),
}));

export const teamsRelations = relations(teams, ({ many }) => ({
  members: many(teamMembers),
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  assignee: one(employees, {
    fields: [tasks.assignedEmployeeId],
    references: [employees.id],
  }),
  team: one(teams, {
    fields: [tasks.assignedTeamId],
    references: [teams.id],
  }),
  subtasks: many(subtasks),
  updates: many(taskUpdates),
}));
