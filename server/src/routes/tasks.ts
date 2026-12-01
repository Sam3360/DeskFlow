import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  bulkUpdateTasksSchema,
  createSubtaskSchema,
  createTaskSchema,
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

      const tasks = await client.task.findMany({
        where: {
          workspaceId,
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

      if (input.status === 'DONE' && existing.status !== 'DONE') {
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

      res.json({ task: serializeTask(updated) });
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
