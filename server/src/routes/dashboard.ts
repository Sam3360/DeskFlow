import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  addDays,
  isOverdue,
  startOfWeek,
  toDateStr,
  todayStr,
} from '../../../shared/dates.js';
import { resolveWorkspaceId } from '../db.js';
import { asyncHandler } from '../lib/errors.js';
import {
  serializeActivity,
  serializeNote,
  serializeProject,
  serializeTask,
} from '../lib/serializers.js';

export function createDashboardRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const today = todayStr();

      const [tasks, projects, activities, notes, workspace] = await Promise.all([
        client.task.findMany({
          where: { workspaceId, archived: false },
          include: { project: true, subtasks: true },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        }),
        client.project.findMany({
          where: { workspaceId },
          include: { tasks: { select: { status: true, archived: true } } },
          orderBy: { updatedAt: 'desc' },
        }),
        client.activityLog.findMany({
          where: { workspaceId },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),
        client.note.findMany({
          where: { workspaceId, archived: false },
          include: { project: true },
          orderBy: { updatedAt: 'desc' },
          take: 4,
        }),
        client.workspace.findUnique({
          where: { id: workspaceId },
          select: { weekStartsOn: true },
        }),
      ]);

      const nonCancelled = tasks.filter((t) => t.status !== 'CANCELLED');
      const totalTasks = nonCancelled.length;
      const completedTasks = nonCancelled.filter((t) => t.status === 'DONE').length;
      const pendingTasks = nonCancelled.filter((t) => t.status !== 'DONE').length;
      const overdueTasks = nonCancelled.filter((t) =>
        isOverdue(t.dueDate, t.status, today)
      ).length;
      const activeProjects = projects.filter((p) => p.status === 'ACTIVE').length;
      const completionRate =
        totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

      const todayTasks = tasks
        .filter((t) => t.dueDate === today && t.status !== 'CANCELLED')
        .map(serializeTask);

      const upcomingDeadlines = tasks
        .filter(
          (t) =>
            Boolean(t.dueDate) &&
            t.status !== 'DONE' &&
            t.status !== 'CANCELLED'
        )
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
        .slice(0, 6)
        .map(serializeTask);

      const projectProgress = projects
        .filter((p) => p.status !== 'ARCHIVED')
        .slice(0, 6)
        .map(serializeProject);

      const hasSampleData =
        tasks.some((t) => t.isSample) || projects.some((p) => p.isSample);

      const weekStart = startOfWeek(today, workspace?.weekStartsOn ?? 1);
      const weekEnd = addDays(weekStart, 6);
      const completedThisWeek = tasks.filter(
        (t) => t.completedAt && toDateStr(t.completedAt) >= weekStart
      ).length;
      const createdThisWeek = tasks.filter(
        (t) => toDateStr(t.createdAt) >= weekStart
      ).length;
      const dueThisWeek = tasks.filter(
        (t) =>
          t.dueDate &&
          t.dueDate >= weekStart &&
          t.dueDate <= weekEnd &&
          t.status !== 'DONE' &&
          t.status !== 'CANCELLED'
      ).length;

      const completedDaySet = new Set(
        tasks.filter((t) => t.completedAt).map((t) => toDateStr(t.completedAt as Date))
      );
      let activeStreakDays = 0;
      let streakCursor = completedDaySet.has(today) ? today : addDays(today, -1);
      for (let i = 0; i < 365; i++) {
        if (!completedDaySet.has(streakCursor)) break;
        activeStreakDays += 1;
        streakCursor = addDays(streakCursor, -1);
      }

      res.json({
        stats: {
          totalTasks,
          completedTasks,
          pendingTasks,
          overdueTasks,
          activeProjects,
          completionRate,
        },
        todayTasks,
        upcomingDeadlines,
        projectProgress,
        recentNotes: notes.map(serializeNote),
        weekOverview: {
          completedThisWeek,
          createdThisWeek,
          dueThisWeek,
          activeStreakDays,
        },
        recentActivity: activities.map(serializeActivity),
        hasSampleData,
      });
    })
  );

  return router;
}
