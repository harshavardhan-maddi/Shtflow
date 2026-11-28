import { count } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  consentRecords,
  employees,
  organisationSettings,
  roles,
} from '../db/schema.ts';
import { getIstDateString } from '../utils/workforce.ts';
import { hashSecret } from './crypto.ts';

let seedPromise: Promise<void> | null = null;
let seededChecked = false;

// Pre-computed salted scrypt hash for the default Main Admin password
const DEFAULT_MAIN_ADMIN_SALT = '82739fd71163b8e6052bc57a7868aeee';
const DEFAULT_MAIN_ADMIN_HASH = '87ce30980023f48616be06346ba0beefb8b5492c1755636fbc79b45717ba3a6a';

export async function ensureSeeded(): Promise<void> {
  if (seededChecked) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [{ value: roleCount }] = await db.select({ value: count() }).from(roles);
      if (roleCount > 0) {
        seededChecked = true;
        return;
      }

      // 1. Organisation settings
      await db.insert(organisationSettings).values({
        orgName: 'Sakith Harvan Technologies',
        productName: 'SHT Flow',
        tagline: 'One Workspace. Every Task. One Team.',
        timezone: 'Asia/Kolkata',
        defaultShiftStart: '09:30',
        defaultShiftEnd: '18:30',
        gracePeriodMinutes: 15,
        absenceDeadlineTime: '13:00',
        halfDayThresholdHours: 4,
        defaultBreakMinutes: 60,
        weeklyOffDaysJson: JSON.stringify(['Saturday', 'Sunday']),
        leaveApprovalHierarchy: 'team_leader_then_admin',
        policyVersion: '2026.1',
        retentionDays: 1825,
      });

      // 2. System Roles
      const insertedRoles = await db
        .insert(roles)
        .values([
          {
            name: 'Super Admin',
            slug: 'super_admin',
            description:
              'Full control over Sakith Harvan Technologies workspace, administrators, settings, and audit trails.',
            permissionsJson: JSON.stringify([
              'manage_admins',
              'manage_employees',
              'manage_roles',
              'manage_teams',
              'assign_tasks',
              'monitor_all_attendance',
              'approve_leaves',
              'approve_permissions',
              'manage_holidays',
              'configure_work_hours',
              'view_all_reports',
              'manage_settings',
              'view_audit_logs',
            ]),
            isSystem: true,
          },
          {
            name: 'Administrator / HR',
            slug: 'admin_hr',
            description:
              'Manages staff onboarding, teams, attendance monitoring, leave approvals, holidays, and workforce reports.',
            permissionsJson: JSON.stringify([
              'manage_employees',
              'manage_teams',
              'assign_tasks',
              'monitor_all_attendance',
              'approve_leaves',
              'approve_permissions',
              'manage_holidays',
              'view_all_reports',
            ]),
            isSystem: true,
          },
          {
            name: 'Team Leader',
            slug: 'team_leader',
            description:
              'Manages assigned team members, distributes subtasks, reviews daily reports, and recommends leave requests.',
            permissionsJson: JSON.stringify([
              'view_team_members',
              'view_team_attendance',
              'assign_team_tasks',
              'create_subtasks',
              'review_daily_reports',
              'recommend_team_leaves',
              'approve_task_completion',
              'submit_team_reports',
            ]),
            isSystem: true,
          },
          {
            name: 'Staff Member',
            slug: 'staff',
            description:
              'Accesses personal dashboard, attendance punch-in/out, assigned tasks, daily reports, leave applications, and holidays.',
            permissionsJson: JSON.stringify([
              'view_own_profile',
              'punch_attendance',
              'view_own_tasks',
              'update_task_progress',
              'submit_daily_reports',
              'apply_leave',
              'apply_permission',
              'view_holidays',
              'view_personal_calendar',
            ]),
            isSystem: true,
          },
        ])
        .returning();

      const roleMap = new Map(insertedRoles.map((r) => [r.slug, r.id]));

      // 3. Single Main Super Admin only (0 candidates, 0 team leaders, 0 attendance)
      const adminUserId = (process.env.MAIN_ADMIN_USER_ID || 'SASHT').trim().toUpperCase();
      const envPassword = (process.env.MAIN_ADMIN_PASSWORD || '').trim();
      const creds = envPassword
        ? hashSecret(envPassword)
        : { hash: DEFAULT_MAIN_ADMIN_HASH, salt: DEFAULT_MAIN_ADMIN_SALT };

      const [superAdmin] = await db
        .insert(employees)
        .values({
          employeeId: adminUserId,
          fullName: 'Super Admin',
          email: 'maddiprasad2005@gmail.com',
          mobileHash: creds.hash,
          mobileSalt: creds.salt,
          mobileMasked: 'Protected',
          designation: 'Main Administrator',
          department: 'Administration',
          roleId: roleMap.get('super_admin'),
          roleSlug: 'super_admin',
          teamId: null,
          dateOfJoining: getIstDateString(),
          employmentType: 'Full-Time',
          dailyWorkingHours: 8,
          weeklyWorkingDays: 5,
          shiftStartTime: '09:30',
          shiftEndTime: '18:30',
          breakDurationMinutes: 60,
          status: 'Active',
          consentAccepted: true,
          consentVersion: '2026.1',
          consentAcceptedAt: new Date(),
        })
        .returning();

      await db.insert(consentRecords).values([
        {
          employeeId: superAdmin.id,
          policyVersion: '2026.1',
          consentCategory: 'terms_and_conditions',
          accepted: true,
        },
        {
          employeeId: superAdmin.id,
          policyVersion: '2026.1',
          consentCategory: 'privacy_policy',
          accepted: true,
        },
        {
          employeeId: superAdmin.id,
          policyVersion: '2026.1',
          consentCategory: 'necessary_cookies',
          accepted: true,
        },
      ]);

      await db.insert(auditLogs).values({
        actorEmployeeId: superAdmin.id,
        actorName: superAdmin.fullName,
        actorRole: 'super_admin',
        action: 'ORG_INITIALIZED',
        entityType: 'organisation_settings',
        entityId: '1',
        detailsJson: JSON.stringify({ timezone: 'Asia/Kolkata', policyVersion: '2026.1' }),
      });

      seededChecked = true;
    } catch (error) {
      seedPromise = null;
      throw error;
    }
  })();

  return seedPromise;
}
