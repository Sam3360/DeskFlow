import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  createProjectSchema,
  updateProjectSchema,
} from '../../../shared/schemas.js';
import { resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { AppError, asyncHandler, paramStr } from '../lib/errors.js';
import {
  serializeNote,
  serializeProject,
  serializeTask,
} from '../lib/serializers.js';

export function createProjectsRouter(client: PrismaClient) {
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

      const projects = await client.project.findMany({
        where: {
          workspaceId,
          ...(status ? { status } : {}),
        },
        include: {
          tasks: { select: { status: true, archived: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ projects: projects.map(serializeProject) });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const project = await client.project.findUnique({
        where: { id },
        include: {
          tasks: {
            where: { archived: false },
            include: { project: true, subtasks: true },
            orderBy: [{ status: 'asc' }, { position: 'asc' }, { createdAt: 'desc' }],
          },
          notes: {
            where: { archived: false },
            include: { project: true },
            orderBy: { updatedAt: 'desc' },
          },
        },
      });

      if (!project) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
      }

      res.json({
        project: serializeProject(project),
        tasks: project.tasks.map(serializeTask),
        notes: project.notes.map(serializeNote),
      });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createProjectSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      const project = await client.project.create({
        data: {
          workspaceId,
          name: input.name,
          description: input.description,
          color: input.color,
          icon: input.icon,
          status: input.status,
          startDate: input.startDate ?? null,
          targetDate: input.targetDate ?? null,
        },
        include: { tasks: { select: { status: true, archived: true } } },
      });

      await logActivity(client, {
        workspaceId,
        entityType: 'PROJECT',
        entityId: project.id,
        action: 'CREATED',
        title: project.name,
      });

      res.status(201).json({ project: serializeProject(project) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateProjectSchema.parse(req.body);
      const existing = await client.project.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
      }

      const { workspaceId: _ws, ...data } = input;
      const updated = await client.project.update({
        where: { id: existing.id },
        data,
        include: { tasks: { select: { status: true, archived: true } } },
      });

      const action =
        input.status === 'ARCHIVED' && existing.status !== 'ARCHIVED'
          ? 'ARCHIVED'
          : 'UPDATED';
      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'PROJECT',
        entityId: updated.id,
        action,
        title: updated.name,
      });

      res.json({ project: serializeProject(updated) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const existing = await client.project.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
      }

      await client.project.delete({ where: { id: existing.id } });
      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'PROJECT',
        entityId: existing.id,
        action: 'DELETED',
        title: existing.name,
      });

      res.json({ deleted: true });
    })
  );

  return router;
}
