import { count, eq } from 'drizzle-orm';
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
const DEFAULT_ADMIN_EMAIL = 'maddiprasad2005@gmail.com';
const FALLBACK_ADMIN_EMAIL = 'superadmin@sakithharvantechnologies.in';

const SYSTEM_ROLES = [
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
];

export async function ensureSeeded(): Promise<void> {
  if (seededChecked) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      // 1. Ensure Organisation settings exist
      const [{ value: settingsCount }] = await db
        .select({ value: count() })
        .from(organisationSettings);
      if (settingsCount === 0) {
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
      }

      // 2. Ensure all System Roles exist
      await db.insert(roles).values(SYSTEM_ROLES).onConflictDoNothing({ target: roles.slug });
      const allRoles = await db.select().from(roles);
      const roleMap = new Map(allRoles.map((r) => [r.slug, r.id]));
      const superAdminRoleId = roleMap.get('super_admin') ?? null;

      // 3. Always ensure the Main Super Admin (SASHT) exists, is Active, and has valid scrypt credentials
      const adminUserId = (process.env.MAIN_ADMIN_USER_ID || 'SASHT').trim().toUpperCase();
      const envPassword = (process.env.MAIN_ADMIN_PASSWORD || '').trim();
      const targetCreds = envPassword
        ? hashSecret(envPassword)
        : { hash: DEFAULT_MAIN_ADMIN_HASH, salt: DEFAULT_MAIN_ADMIN_SALT };

      const [existingAdmin] = await db
        .select()
        .from(employees)
        .where(eq(employees.employeeId, adminUserId))
        .limit(1);

      if (existingAdmin) {
        // Only (re)write credentials when they are missing. Resetting them on every cold start
        // would undo a password the admin changed from their profile. MAIN_ADMIN_PASSWORD keeps
        // working as a recovery password through the login check in routes/auth.ts.
        const credsMatch = Boolean(existingAdmin.mobileHash && existingAdmin.mobileSalt);

        const needsRepair =
          existingAdmin.roleSlug !== 'super_admin' ||
          existingAdmin.roleId !== superAdminRoleId ||
          existingAdmin.status !== 'Active' ||
          !existingAdmin.consentAccepted ||
          !credsMatch;

        if (needsRepair) {
          await db
            .update(employees)
            .set({
              roleId: superAdminRoleId,
              roleSlug: 'super_admin',
              status: 'Active',
              ...(credsMatch
                ? {}
                : { mobileHash: targetCreds.hash, mobileSalt: targetCreds.salt, mobileMasked: 'Protected' }),
              consentAccepted: true,
              consentVersion: existingAdmin.consentVersion || '2026.1',
              consentAcceptedAt: existingAdmin.consentAcceptedAt ?? new Date(),
              updatedAt: new Date(),
            })
            .where(eq(employees.id, existingAdmin.id));
        }

        seededChecked = true;
        return;
      }

      // If an earlier seeded Super Admin exists under the default admin email (e.g. legacy ID), upgrade it to SASHT
      const [existingByEmail] = await db
        .select()
        .from(employees)
        .where(eq(employees.email, DEFAULT_ADMIN_EMAIL))
        .limit(1);

      if (existingByEmail && existingByEmail.roleSlug === 'super_admin') {
        await db
          .update(employees)
          .set({
            employeeId: adminUserId,
            roleId: superAdminRoleId,
            roleSlug: 'super_admin',
            status: 'Active',
            mobileHash: targetCreds.hash,
            mobileSalt: targetCreds.salt,
            mobileMasked: 'Protected',
            consentAccepted: true,
            consentVersion: existingByEmail.consentVersion || '2026.1',
            consentAcceptedAt: existingByEmail.consentAcceptedAt ?? new Date(),
            updatedAt: new Date(),
          })
          .where(eq(employees.id, existingByEmail.id));

        seededChecked = true;
        return;
      }

      const adminEmail = existingByEmail ? FALLBACK_ADMIN_EMAIL : DEFAULT_ADMIN_EMAIL;

      const [superAdmin] = await db
        .insert(employees)
        .values({
          employeeId: adminUserId,
          fullName: 'Super Admin',
          email: adminEmail,
          mobileHash: targetCreds.hash,
          mobileSalt: targetCreds.salt,
          mobileMasked: 'Protected',
          designation: 'Main Administrator',
          department: 'Administration',
          roleId: superAdminRoleId,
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
