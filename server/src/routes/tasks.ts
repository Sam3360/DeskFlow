import { Router } from 'express';
import { randomUUID } from 'crypto';
import type { PrismaClient, Task as PrismaTask } from '@prisma/client';
import { nextRecurrenceDate, todayStr } from '../../../shared/dates.js';
import type { RecurrenceRule } from '../../../shared/types.js';
import {
  bulkUpdateTasksSchema,
  createSubtaskSchema,
  createTaskSchema,
  reorderTasksSchema,
  updateSubtaskSchema,
  updateTaskSchema,
} from '../../../shared/schemas.js';
import { resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { AppError, asyncHandler, paramStr } from '../lib/errors.js';
import { serializeSubtask, serializeTask } from '../lib/serializers.js';

const PRIORITY_WEIGHT: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Creates the next occurrence of a recurring task. Re-occurrences are grouped by
 * seriesId and deduplicated by due date so completing the same task twice can
 * never create duplicate upcoming tasks.
 */
async function createNextOccurrence(
  client: PrismaClient,
  task: PrismaTask,
  rule: RecurrenceRule
) {
  const nextDueDate = nextRecurrenceDate(task.dueDate, rule, todayStr());
  if (!nextDueDate) return null;

  const seriesId = task.seriesId ?? task.id;
  if (!task.seriesId) {
    await client.task.update({ where: { id: task.id }, data: { seriesId } });
  }

  const duplicate = await client.task.findFirst({
    where: { seriesId, dueDate: nextDueDate },
    select: { id: true },
  });
  if (duplicate) return null;

  const subtasks = await client.subtask.findMany({
    where: { taskId: task.id },
    orderBy: { position: 'asc' },
  });

  const created = await client.task.create({
    data: {
      workspaceId: task.workspaceId,
      projectId: task.projectId,
      title: task.title,
      description: task.description,
      status: 'TODO',
      priority: task.priority,
      dueDate: nextDueDate,
      dueTime: task.dueTime,
      tags: task.tags,
      position: task.position,
      recurrence: rule,
      seriesId,
      subtasks: subtasks.length
        ? {
            create: subtasks.map((s, idx) => ({
              title: s.title,
              completed: false,
              position: idx,
            })),
          }
        : undefined,
    },
    include: { project: true, subtasks: true },
  });

  await logActivity(client, {
    workspaceId: task.workspaceId,
    entityType: 'TASK',
    entityId: created.id,
    action: 'CREATED',
    title: `${created.title} (next ${rule.toLowerCase()} occurrence)`,
  });

  return created;
}

export function createTasksRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const status =
        typeof req.query.status === 'string' && req.query.status !== 'ALL'
          ? req.query.status
          : undefined;
      const priority =
        typeof req.query.priority === 'string' && req.query.priority !== 'ALL'
          ? req.query.priority
          : undefined;
      const projectId =
        typeof req.query.projectId === 'string' && req.query.projectId !== 'ALL'
          ? req.query.projectId
          : undefined;
      const search =
        typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const sortBy =
        typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
      const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';
      const archived = req.query.archived === 'true';
      const due =
        req.query.due === 'today' ||
        req.query.due === 'upcoming' ||
        req.query.due === 'overdue'
          ? req.query.due
          : undefined;
      const tag =
        typeof req.query.tag === 'string' && req.query.tag !== 'ALL'
          ? req.query.tag.toLowerCase()
          : '';
      const today = todayStr();

      const dueFilter =
        due === 'today'
          ? { dueDate: today }
          : due === 'upcoming'
          ? { dueDate: { gt: today }, status: { notIn: ['DONE', 'CANCELLED'] } }
          : due === 'overdue'
          ? { dueDate: { lt: today }, status: { notIn: ['DONE', 'CANCELLED'] } }
          : {};

      const tasks = await client.task.findMany({
        where: {
          workspaceId,
          archived,
          ...dueFilter,
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          ...(projectId === 'NONE'
            ? { projectId: null }
            : projectId
            ? { projectId }
            : {}),
        },
        include: {
          project: true,
          subtasks: true,
        },
        orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
      });

      let filtered = tasks.map(serializeTask);

      if (tag) {
        filtered = filtered.filter((t) =>
          t.tags.some((item) => item.toLowerCase() === tag)
        );
      }

      if (search) {
        filtered = filtered.filter(
          (t) =>
            t.title.toLowerCase().includes(search) ||
            t.description.toLowerCase().includes(search) ||
            t.tags.some((tag) => tag.toLowerCase().includes(search))
        );
      }

      filtered.sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'dueDate') {
          if (!a.dueDate && !b.dueDate) cmp = 0;
          else if (!a.dueDate) return 1;
          else if (!b.dueDate) return -1;
          else cmp = a.dueDate.localeCompare(b.dueDate);
        } else if (sortBy === 'priority') {
          cmp = (PRIORITY_WEIGHT[a.priority] ?? 0) - (PRIORITY_WEIGHT[b.priority] ?? 0);
        } else if (sortBy === 'position') {
          cmp = a.position - b.position;
        } else {
          cmp = a.createdAt.localeCompare(b.createdAt);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

      res.json({ tasks: filtered });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createTaskSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      if (input.projectId) {
        const project = await client.project.findFirst({
          where: { id: input.projectId, workspaceId },
        });
        if (!project) {
          throw new AppError(404, 'PROJECT_NOT_FOUND', 'Associated project not found');
        }
      }

      const maxPos = await client.task.aggregate({
        where: { workspaceId, status: input.status },
        _max: { position: true },
      });

      const task = await client.task.create({
        data: {
          workspaceId,
          projectId: input.projectId ?? null,
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          dueDate: input.dueDate ?? null,
          dueTime: input.dueTime ?? null,
          tags: JSON.stringify(input.tags),
          position: input.position ?? (maxPos._max.position ?? -1) + 1,
          recurrence: input.recurrence,
          seriesId: input.recurrence !== 'NONE' ? randomUUID() : null,
          completedAt: input.status === 'DONE' ? new Date() : null,
          subtasks: input.subtasks?.length
            ? {
                create: input.subtasks.map((s, idx) => ({
                  title: s.title,
                  completed: s.completed,
                  position: idx,
                })),
              }
            : undefined,
        },
        include: { project: true, subtasks: true },
      });

      await logActivity(client, {
        workspaceId,
        entityType: 'TASK',
        entityId: task.id,
        action: task.status === 'DONE' ? 'COMPLETED' : 'CREATED',
        title: task.title,
      });

      res.status(201).json({ task: serializeTask(task) });
    })
  );

  router.post(
    '/bulk',
    asyncHandler(async (req, res) => {
      const input = bulkUpdateTasksSchema.parse(req.body);
      const existing = await client.task.findMany({
        where: { id: { in: input.ids } },
      });
      if (existing.length === 0) {
        throw new AppError(404, 'TASKS_NOT_FOUND', 'No matching tasks found');
      }

      const workspaceId = existing[0].workspaceId;

      if (input.delete) {
        await client.task.deleteMany({ where: { id: { in: input.ids } } });
        await logActivity(client, {
          workspaceId,
          entityType: 'TASK',
          entityId: input.ids[0],
          action: 'DELETED',
          title: `${existing.length} task${existing.length > 1 ? 's' : ''}`,
        });
        res.json({ deletedCount: existing.length });
        return;
      }

      const updateData: Record<string, unknown> = {};
      if (input.status !== undefined) {
        updateData.status = input.status;
        updateData.completedAt = input.status === 'DONE' ? new Date() : null;
      }
      if (input.priority !== undefined) updateData.priority = input.priority;
      if (input.projectId !== undefined) updateData.projectId = input.projectId;

      await client.task.updateMany({
        where: { id: { in: input.ids } },
        data: updateData,
      });

      const updated = await client.task.findMany({
        where: { id: { in: input.ids } },
        include: { project: true, subtasks: true },
      });

      res.json({ tasks: updated.map(serializeTask) });
    })
  );

  /**
   * Persists manual Kanban ordering. The client sends the full ordered list of a
   * column plus the column status, which covers both reordering inside a column
   * and moving a card between columns. Completion side effects (completedAt,
   * activity, next recurrence) are applied only to tasks that actually changed
   * status, so reordering a column never fabricates progress.
   */
  router.post(
    '/reorder',
    asyncHandler(async (req, res) => {
      const input = reorderTasksSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      const uniqueIds = new Set(input.orderedIds);
      if (uniqueIds.size !== input.orderedIds.length) {
        throw new AppError(
          400,
          'INVALID_ORDER',
          'Each task may appear only once in a column order'
        );
      }

      const existing = await client.task.findMany({
        where: { id: { in: input.orderedIds } },
      });
      if (existing.length !== input.orderedIds.length) {
        throw new AppError(
          404,
          'TASKS_NOT_FOUND',
          'Some tasks in this order no longer exist'
        );
      }
      if (existing.some((task) => task.workspaceId !== workspaceId)) {
        throw new AppError(
          404,
          'TASKS_NOT_FOUND',
          'Some tasks in this order are not in the active workspace'
        );
      }

      const byId = new Map(existing.map((task) => [task.id, task]));
      const updates = input.orderedIds.map((id, index) => {
        const task = byId.get(id)!;
        const data: Record<string, unknown> = { position: index, status: input.status };
        if (input.status === 'DONE' && task.status !== 'DONE') {
          data.completedAt = new Date();
        } else if (input.status !== 'DONE' && task.status === 'DONE') {
          data.completedAt = null;
        }
        return client.task.update({ where: { id }, data });
      });

      const updated = await client.$transaction(updates);

      const nextOccurrences: PrismaTask[] = [];
      for (const task of updated) {
        const previous = byId.get(task.id)!;
        if (task.status === 'DONE' && previous.status !== 'DONE') {
          await logActivity(client, {
            workspaceId,
            entityType: 'TASK',
            entityId: task.id,
            action: 'COMPLETED',
            title: task.title,
          });
          if ((task.recurrence as RecurrenceRule) !== 'NONE') {
            const next = await createNextOccurrence(
              client,
              task,
              task.recurrence as RecurrenceRule
            );
            if (next) nextOccurrences.push(next);
          }
        } else if (task.status !== 'DONE' && previous.status === 'DONE') {
          await logActivity(client, {
            workspaceId,
            entityType: 'TASK',
            entityId: task.id,
            action: 'REOPENED',
            title: task.title,
          });
        }
      }

      res.json({
        tasks: updated.map(serializeTask),
        nextOccurrences: nextOccurrences.map(serializeTask),
      });
    })
  );

  router.post(
    '/:id/duplicate',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const existing = await client.task.findUnique({
        where: { id },
        include: { subtasks: { orderBy: { position: 'asc' } } },
      });
      if (!existing) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }

      const maxPos = await client.task.aggregate({
        where: { workspaceId: existing.workspaceId, status: existing.status },
        _max: { position: true },
      });

      const copy = await client.task.create({
        data: {
          workspaceId: existing.workspaceId,
          projectId: existing.projectId,
          title: `${existing.title} (copy)`,
          description: existing.description,
          status: existing.status,
          priority: existing.priority,
          dueDate: existing.dueDate,
          dueTime: existing.dueTime,
          tags: existing.tags,
          position: (maxPos._max.position ?? -1) + 1,
          recurrence: 'NONE',
          completedAt: existing.status === 'DONE' ? new Date() : null,
          subtasks: existing.subtasks.length
            ? {
                create: existing.subtasks.map((s, idx) => ({
                  title: s.title,
                  completed: s.completed,
                  position: idx,
                })),
              }
            : undefined,
        },
        include: { project: true, subtasks: true },
      });

      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'TASK',
        entityId: copy.id,
        action: 'CREATED',
        title: copy.title,
      });

      res.status(201).json({ task: serializeTask(copy) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateTaskSchema.parse(req.body);
      const existing = await client.task.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }

      const data: Record<string, unknown> = {};
      if (input.projectId !== undefined) data.projectId = input.projectId;
      if (input.title !== undefined) data.title = input.title;
      if (input.description !== undefined) data.description = input.description;
      if (input.priority !== undefined) data.priority = input.priority;
      if (input.dueDate !== undefined) data.dueDate = input.dueDate;
      if (input.dueTime !== undefined) data.dueTime = input.dueTime;
      if (input.tags !== undefined) data.tags = JSON.stringify(input.tags);
      if (input.position !== undefined) data.position = input.position;
      if (input.archived !== undefined) data.archived = input.archived;
      if (input.recurrence !== undefined) {
        data.recurrence = input.recurrence;
        if (input.recurrence !== 'NONE' && !existing.seriesId) {
          data.seriesId = randomUUID();
        }
      }
      if (input.status !== undefined) {
        data.status = input.status;
        if (input.status === 'DONE' && existing.status !== 'DONE') {
          data.completedAt = new Date();
        } else if (input.status !== 'DONE' && existing.status === 'DONE') {
          data.completedAt = null;
        }
      }

      const updated = await client.task.update({
        where: { id: existing.id },
        data,
        include: { project: true, subtasks: true },
      });

      const justCompleted = input.status === 'DONE' && existing.status !== 'DONE';
      const activeRule = (input.recurrence ?? existing.recurrence) as RecurrenceRule;
      const nextOccurrence =
        justCompleted && activeRule !== 'NONE'
          ? await createNextOccurrence(client, updated, activeRule)
          : null;

      if (justCompleted) {
        await logActivity(client, {
          workspaceId: existing.workspaceId,
          entityType: 'TASK',
          entityId: updated.id,
          action: 'COMPLETED',
          title: updated.title,
        });
      } else if (
        input.status &&
        input.status !== 'DONE' &&
        existing.status === 'DONE'
      ) {
        await logActivity(client, {
          workspaceId: existing.workspaceId,
          entityType: 'TASK',
          entityId: updated.id,
          action: 'REOPENED',
          title: updated.title,
        });
      } else {
        await logActivity(client, {
          workspaceId: existing.workspaceId,
          entityType: 'TASK',
          entityId: updated.id,
          action: 'UPDATED',
          title: updated.title,
        });
      }

      res.json({
        task: serializeTask(updated),
        nextOccurrence: nextOccurrence ? serializeTask(nextOccurrence) : null,
      });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const existing = await client.task.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }

      await client.task.delete({ where: { id: existing.id } });
      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'TASK',
        entityId: existing.id,
        action: 'DELETED',
        title: existing.title,
      });

      res.json({ deleted: true });
    })
  );

  // Subtasks
  router.post(
    '/:id/subtasks',
    asyncHandler(async (req, res) => {
      const taskId = paramStr(req.params.id);
      const input = createSubtaskSchema.parse(req.body);
      const task = await client.task.findUnique({ where: { id: taskId } });
      if (!task) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }

      const maxPos = await client.subtask.aggregate({
        where: { taskId: task.id },
        _max: { position: true },
      });

      const subtask = await client.subtask.create({
        data: {
          taskId: task.id,
          title: input.title,
          completed: input.completed,
          position: (maxPos._max.position ?? -1) + 1,
        },
      });

      res.status(201).json({ subtask: serializeSubtask(subtask) });
    })
  );

  router.patch(
    '/:id/subtasks/:subtaskId',
    asyncHandler(async (req, res) => {
      const taskId = paramStr(req.params.id);
      const subtaskId = paramStr(req.params.subtaskId);
      const input = updateSubtaskSchema.parse(req.body);
      const subtask = await client.subtask.findFirst({
        where: { id: subtaskId, taskId },
      });
      if (!subtask) {
        throw new AppError(404, 'SUBTASK_NOT_FOUND', 'Subtask not found');
      }

      const updated = await client.subtask.update({
        where: { id: subtask.id },
        data: input,
      });

      res.json({ subtask: serializeSubtask(updated) });
    })
  );

  router.delete(
    '/:id/subtasks/:subtaskId',
    asyncHandler(async (req, res) => {
      const taskId = paramStr(req.params.id);
      const subtaskId = paramStr(req.params.subtaskId);
      const subtask = await client.subtask.findFirst({
        where: { id: subtaskId, taskId },
      });
      if (!subtask) {
        throw new AppError(404, 'SUBTASK_NOT_FOUND', 'Subtask not found');
      }

      await client.subtask.delete({ where: { id: subtask.id } });
      res.json({ deleted: true });
    })
  );

  return router;
}
