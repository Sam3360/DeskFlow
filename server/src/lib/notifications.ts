import type { PrismaClient } from '@prisma/client';
import { todayStr } from '../../../shared/dates.js';
import { serializeNotification } from './serializers.js';
import type { AppNotification } from '../../../shared/types.js';

const DUE_SOON_WINDOW_DAYS = 2;

function addDaysToStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generates deadline notifications for open tasks, avoiding duplicates through a
 * stable dedupe key per (type, task, due date). Notification preferences are
 * respected: nothing is generated when notifications are disabled.
 */
export async function syncNotifications(
  client: PrismaClient,
  workspaceId: string
): Promise<AppNotification[]> {
  const profile = await client.userProfile.findFirst();
  if (!profile || !profile.notificationsEnabled) return [];

  const today = todayStr();
  const windowEnd = addDaysToStr(today, DUE_SOON_WINDOW_DAYS);

  const tasks = await client.task.findMany({
    where: {
      workspaceId,
      archived: false,
      dueDate: { not: null, lte: windowEnd },
      status: { notIn: ['DONE', 'CANCELLED'] },
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      dueTime: true,
      priority: true,
    },
  });

  type Pending = {
    type: 'OVERDUE' | 'DUE_SOON';
    title: string;
    message: string;
    entityId: string;
    dedupeKey: string;
  };

  const pending: Pending[] = [];
  for (const task of tasks) {
    const dueDate = task.dueDate as string;
    const isOverdue = dueDate < today;
    if (isOverdue && !profile.notifyOverdue) continue;
    if (!isOverdue && !profile.notifyDueSoon) continue;

    const type: Pending['type'] = isOverdue ? 'OVERDUE' : 'DUE_SOON';
    pending.push({
      type,
      title: isOverdue ? 'Task overdue' : 'Task due soon',
      message: `${task.title} · ${dueDate}${task.dueTime ? ` at ${task.dueTime}` : ''}`,
      entityId: task.id,
      dedupeKey: `${type}:${task.id}:${dueDate}`,
    });
  }

  if (pending.length === 0) return [];

  const existing = await client.notification.findMany({
    where: { dedupeKey: { in: pending.map((p) => p.dedupeKey) } },
    select: { dedupeKey: true },
  });
  const existingKeys = new Set(existing.map((e) => e.dedupeKey));
  const missing = pending.filter((p) => !existingKeys.has(p.dedupeKey));

  if (missing.length > 0) {
    await client.notification.createMany({
      data: missing.map((p) => ({
        workspaceId,
        type: p.type,
        title: p.title,
        message: p.message,
        entityType: 'TASK',
        entityId: p.entityId,
        dedupeKey: p.dedupeKey,
      })),
    });
  }

  const notifications = await client.notification.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return notifications.map(serializeNotification);
}
