import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { addDays, isOverdue, toDateStr, todayStr } from '../../../shared/dates.js';
import type {
  AnalyticsData,
  TaskPriority,
  TaskStatus,
} from '../../../shared/types.js';
import { resolveWorkspaceId } from '../db.js';
import { asyncHandler } from '../lib/errors.js';

const PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUSES: TaskStatus[] = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'];

export function createAnalyticsRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const rangeParam =
        req.query.range === '7d' ||
        req.query.range === '30d' ||
        req.query.range === '90d' ||
        req.query.range === 'all'
          ? req.query.range
          : '30d';

      const today = todayStr();
      const daysBack =
        rangeParam === '7d'
          ? 6
          : rangeParam === '30d'
          ? 29
          : rangeParam === '90d'
          ? 89
          : 29;
      const startDateStr =
        rangeParam === 'all' ? null : addDays(today, -daysBack);

      const [tasks, projects] = await Promise.all([
        client.task.findMany({ where: { workspaceId, archived: false } }),
        client.project.findMany({
          where: { workspaceId, status: { not: 'ARCHIVED' } },
          include: { tasks: { select: { status: true, archived: true } } },
        }),
      ]);

      const filteredTasks = startDateStr
        ? tasks.filter((t) => toDateStr(t.createdAt) >= startDateStr)
        : tasks;

      const activeTasks = filteredTasks.filter((t) => t.status !== 'CANCELLED');
      const totalTasks = activeTasks.length;
      const completedTasks = activeTasks.filter((t) => t.status === 'DONE').length;
      const completionRate =
        totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
      const overdueTasks = activeTasks.filter((t) =>
        isOverdue(t.dueDate, t.status, today)
      ).length;

      const weekStart = addDays(today, -6);
      const monthStart = addDays(today, -29);
      const weeklyCompleted = tasks.filter(
        (t) => t.completedAt && toDateStr(t.completedAt) >= weekStart
      ).length;
      const monthlyCompleted = tasks.filter(
        (t) => t.completedAt && toDateStr(t.completedAt) >= monthStart
      ).length;

      // Build daily trend buckets across the selected window (for 'all', group last 30 days or from earliest task up to 30 buckets)
      const trendDates: string[] = [];
      const bucketDays = rangeParam === '7d' ? 7 : rangeParam === '90d' ? 14 : 14;
      const windowSpan = rangeParam === '7d' ? 6 : rangeParam === '30d' ? 13 : 13;
      const step = rangeParam === '90d' ? 6 : 1;

      if (rangeParam === '90d') {
        for (let i = 14; i >= 0; i--) {
          trendDates.push(addDays(today, -i * step));
        }
      } else {
        for (let i = windowSpan; i >= 0; i--) {
          trendDates.push(addDays(today, -i));
        }
      }
      void bucketDays;

      const trend = trendDates.map((dStr, idx) => {
        const nextBound =
          rangeParam === '90d'
            ? idx < trendDates.length - 1
              ? trendDates[idx + 1]
              : addDays(today, 1)
            : addDays(dStr, 1);

        const created = tasks.filter((t) => {
          const c = toDateStr(t.createdAt);
          return c >= dStr && c < nextBound;
        }).length;

        const completed = tasks.filter((t) => {
          if (!t.completedAt) return false;
          const c = toDateStr(t.completedAt);
          return c >= dStr && c < nextBound;
        }).length;

        const [, m, d] = dStr.split('-');
        return {
          date: dStr,
          label: `${m}/${d}`,
          created,
          completed,
        };
      });

      const byPriority = PRIORITIES.map((priority) => ({
        priority,
        count: activeTasks.filter((t) => t.priority === priority).length,
      }));

      const byStatus = STATUSES.map((status) => ({
        status,
        count: filteredTasks.filter((t) => t.status === status).length,
      }));

      const projectProgress = projects.map((p) => {
        const pTasks = p.tasks.filter((t) => t.status !== 'CANCELLED');
        const done = pTasks.filter((t) => t.status === 'DONE').length;
        const total = pTasks.length;
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          total,
          completed: done,
          progress: total === 0 ? 0 : Math.round((done / total) * 100),
        };
      });

      const payload: AnalyticsData = {
        range: rangeParam,
        summary: {
          totalTasks,
          completedTasks,
          completionRate,
          overdueTasks,
          weeklyCompleted,
          monthlyCompleted,
        },
        trend,
        byPriority,
        byStatus,
        projectProgress,
      };

      res.json(payload);
    })
  );

  return router;
}
