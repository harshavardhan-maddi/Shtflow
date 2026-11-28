import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, employees, notifications, teams } from '../db/schema.ts';
import { realtimeHub } from './realtime.ts';

export type SafeEmployee = Omit<typeof employees.$inferSelect, 'mobileHash' | 'mobileSalt'>;

export function stripSensitiveEmployee(
  emp: typeof employees.$inferSelect,
  includeContact: boolean = true,
): SafeEmployee {
  const { mobileHash: _h, mobileSalt: _s, ...rest } = emp;
  if (!includeContact) {
    return {
      ...rest,
      mobileMasked: 'Protected',
    };
  }
  return rest;
}

export async function writeAuditLog(params: {
  actorEmployeeId: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorEmployeeId: params.actorEmployeeId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined ? String(params.entityId) : '',
      detailsJson: JSON.stringify(params.details ?? {}),
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export async function pushNotification(params: {
  recipientEmployeeId: number;
  title: string;
  message: string;
  category: 'task' | 'attendance' | 'leave' | 'permission' | 'holiday' | 'announcement' | 'report';
  relatedEntityType?: string;
  relatedEntityId?: number;
}) {
  try {
    const [inserted] = await db
      .insert(notifications)
      .values({
        recipientEmployeeId: params.recipientEmployeeId,
        title: params.title,
        message: params.message,
        category: params.category,
        relatedEntityType: params.relatedEntityType ?? '',
        relatedEntityId: params.relatedEntityId ?? null,
      })
      .returning();

    realtimeHub.broadcast('notification:created', {
      entityId: inserted?.id,
      targetEmployeeId: params.recipientEmployeeId,
    });
  } catch (err) {
    console.error('Failed to push notification:', err);
  }
}

export async function getLedTeamIds(employee: typeof employees.$inferSelect): Promise<number[]> {
  const led = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.teamLeaderEmployeeCode, employee.employeeId));
  return led.map((t) => t.id);
}
