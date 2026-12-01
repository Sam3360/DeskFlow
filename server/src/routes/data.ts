import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { backupPayloadSchema } from '../../../shared/schemas.js';
import type { BackupPayload } from '../../../shared/types.js';
import { ensureInitialized, resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import {
  serializeEvent,
  serializeNote,
  serializeProject,
  serializeTask,
} from '../lib/serializers.js';

export function createDataRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/export',
    asyncHandler(async (req, res) => {
      const { profile } = await ensureInitialized(client);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const workspace = await client.workspace.findUnique({
        where: { id: workspaceId },
      });
      if (!workspace) {
        throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
      }

      const [projects, tasks, folders, notes, events] = await Promise.all([
        client.project.findMany({
          where: { workspaceId },
          include: { tasks: { select: { status: true, archived: true } } },
        }),
        client.task.findMany({
          where: { workspaceId },
          include: { project: true, subtasks: true },
        }),
        client.noteFolder.findMany({ where: { workspaceId } }),
        client.note.findMany({
          where: { workspaceId },
          include: { project: true },
        }),
        client.calendarEvent.findMany({
          where: { workspaceId },
          include: { project: true },
        }),
      ]);

      const payload: BackupPayload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        app: 'deskflow',
        profile: {
          name: profile.name,
          email: profile.email,
          role: profile.role,
          avatarColor: profile.avatarColor,
          theme: profile.theme as BackupPayload['profile']['theme'],
          accentColor: profile.accentColor,
          sidebarCollapsed: profile.sidebarCollapsed,
        },
        workspace: {
          name: workspace.name,
          description: workspace.description,
          icon: workspace.icon,
          color: workspace.color,
          defaultTaskView: workspace.defaultTaskView as BackupPayload['workspace']['defaultTaskView'],
          weekStartsOn: workspace.weekStartsOn,
        },
        projects: projects.map(serializeProject).map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          color: p.color,
          icon: p.icon,
          status: p.status,
          startDate: p.startDate,
          targetDate: p.targetDate,
          isSample: p.isSample,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        })),
        tasks: tasks.map(serializeTask).map((t) => ({
          id: t.id,
          projectId: t.projectId,
          title: t.title,
          description: t.description,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          dueTime: t.dueTime,
          tags: t.tags,
          position: t.position,
          recurrence: t.recurrence,
          completedAt: t.completedAt,
          isSample: t.isSample,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          subtasks: t.subtasks.map((s) => ({
            id: s.id,
            title: s.title,
            completed: s.completed,
            position: s.position,
          })),
        })),
        noteFolders: folders.map((f) => ({
          id: f.id,
          name: f.name,
          color: f.color,
        })),
        notes: notes.map(serializeNote).map((n) => ({
          id: n.id,
          folderId: n.folderId,
          projectId: n.projectId,
          title: n.title,
          content: n.content,
          plainText: n.plainText,
          tags: n.tags,
          pinned: n.pinned,
          archived: n.archived,
          isSample: n.isSample,
          createdAt: n.createdAt,
          updatedAt: n.updatedAt,
        })),
        events: events.map(serializeEvent).map((e) => ({
          id: e.id,
          projectId: e.projectId,
          title: e.title,
          description: e.description,
          date: e.date,
          startTime: e.startTime,
          endTime: e.endTime,
          allDay: e.allDay,
          color: e.color,
          location: e.location,
          isSample: e.isSample,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        })),
      };

      res.json(payload);
    })
  );

  router.post(
    '/import',
    asyncHandler(async (req, res) => {
      const payload = backupPayloadSchema.parse(req.body);
      const { profile } = await ensureInitialized(client);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      let unlinkedReferences = 0;

      // Backups created before the placeholder-identity fix can still contain the
      // old seeded persona. Never restore it over a real profile.
      const restoredProfile = { ...payload.profile };
      if (
        restoredProfile.name === 'Alex Morgan' &&
        restoredProfile.email === 'alex@deskflow.local'
      ) {
        restoredProfile.name = '';
        restoredProfile.email = '';
      }

      await client.$transaction(async (tx) => {
        await tx.userProfile.update({
          where: { id: profile.id },
          data: restoredProfile,
        });

        await tx.workspace.update({
          where: { id: workspaceId },
          data: payload.workspace,
        });

        // Clear existing workspace records safely inside the transaction
        await tx.task.deleteMany({ where: { workspaceId } });
        await tx.note.deleteMany({ where: { workspaceId } });
        await tx.noteFolder.deleteMany({ where: { workspaceId } });
        await tx.calendarEvent.deleteMany({ where: { workspaceId } });
        await tx.project.deleteMany({ where: { workspaceId } });
        await tx.activityLog.deleteMany({ where: { workspaceId } });
        await tx.notification.deleteMany({ where: { workspaceId } });

        // Re-map old IDs to fresh CUIDs to avoid cross-workspace primary key collisions
        const projectIdMap = new Map<string, string>();
        for (const p of payload.projects) {
          const created = await tx.project.create({
            data: {
              workspaceId,
              name: p.name,
              description: p.description,
              color: p.color,
              icon: p.icon,
              status: p.status,
              startDate: p.startDate,
              targetDate: p.targetDate,
              isSample: p.isSample,
            },
          });
          projectIdMap.set(p.id, created.id);
        }

        const folderIdMap = new Map<string, string>();
        for (const f of payload.noteFolders) {
          const created = await tx.noteFolder.create({
            data: {
              workspaceId,
              name: f.name,
              color: f.color,
            },
          });
          folderIdMap.set(f.id, created.id);
        }

        for (const t of payload.tasks) {
          if (t.projectId && !projectIdMap.has(t.projectId)) unlinkedReferences += 1;
          await tx.task.create({
            data: {
              workspaceId,
              projectId: t.projectId ? projectIdMap.get(t.projectId) ?? null : null,
              title: t.title,
              description: t.description,
              status: t.status,
              priority: t.priority,
              dueDate: t.dueDate,
              dueTime: t.dueTime,
              tags: JSON.stringify(t.tags),
              position: t.position,
              recurrence: t.recurrence,
              completedAt: t.completedAt ? new Date(t.completedAt) : null,
              isSample: t.isSample,
              subtasks: t.subtasks.length
                ? {
                    create: t.subtasks.map((s) => ({
                      title: s.title,
                      completed: s.completed,
                      position: s.position,
                    })),
                  }
                : undefined,
            },
          });
        }

        for (const n of payload.notes) {
          if (n.folderId && !folderIdMap.has(n.folderId)) unlinkedReferences += 1;
          if (n.projectId && !projectIdMap.has(n.projectId)) unlinkedReferences += 1;
          await tx.note.create({
            data: {
              workspaceId,
              folderId: n.folderId ? folderIdMap.get(n.folderId) ?? null : null,
              projectId: n.projectId ? projectIdMap.get(n.projectId) ?? null : null,
              title: n.title,
              content: JSON.stringify(n.content),
              plainText: n.plainText,
              tags: JSON.stringify(n.tags),
              pinned: n.pinned,
              archived: n.archived,
              isSample: n.isSample,
            },
          });
        }

        for (const e of payload.events) {
          if (e.projectId && !projectIdMap.has(e.projectId)) unlinkedReferences += 1;
          await tx.calendarEvent.create({
            data: {
              workspaceId,
              projectId: e.projectId ? projectIdMap.get(e.projectId) ?? null : null,
              title: e.title,
              description: e.description,
              date: e.date,
              startTime: e.startTime,
              endTime: e.endTime,
              allDay: e.allDay,
              color: e.color,
              location: e.location,
              isSample: e.isSample,
            },
          });
        }
      });

      await logActivity(client, {
        workspaceId,
        entityType: 'WORKSPACE',
        entityId: workspaceId,
        action: 'UPDATED',
        title: 'Restored workspace from JSON backup',
      });

      res.json({
        imported: true,
        counts: {
          projects: payload.projects.length,
          tasks: payload.tasks.length,
          notes: payload.notes.length,
          events: payload.events.length,
        },
        unlinkedReferences,
      });
    })
  );

  return router;
}
