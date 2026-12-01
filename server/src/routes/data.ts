import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { backupPayloadSchema } from '../../../shared/schemas.js';
import { todayStr } from '../../../shared/dates.js';
import type {
  BackupPayload,
  CsvEntity,
  ImportCounts,
  ImportMode,
} from '../../../shared/types.js';
import { ensureInitialized, resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { toCsv } from '../lib/csv.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import {
  buildExistingIndex,
  buildImportPlan,
  emptyCounts,
  planImportCounts,
} from '../lib/importPlan.js';
import {
  serializeEvent,
  serializeNote,
  serializeProject,
  serializeTask,
} from '../lib/serializers.js';

const CSV_ENTITIES: CsvEntity[] = ['tasks', 'projects', 'notes', 'events'];

function parseImportMode(raw: unknown): ImportMode {
  if (raw === undefined || raw === 'replace') return 'replace';
  if (raw === 'merge') return 'merge';
  throw new AppError(
    400,
    'INVALID_IMPORT_MODE',
    'Import mode must be "replace" or "merge"'
  );
}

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
          defaultTaskView:
            workspace.defaultTaskView as BackupPayload['workspace']['defaultTaskView'],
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

  /**
   * Spreadsheet-friendly export. The JSON backup stays the lossless format;
   * CSV is a readable copy of one record type at a time.
   */
  router.get(
    '/export/csv',
    asyncHandler(async (req, res) => {
      const entity = req.query.entity;
      if (typeof entity !== 'string' || !CSV_ENTITIES.includes(entity as CsvEntity)) {
        throw new AppError(
          400,
          'INVALID_EXPORT_ENTITY',
          'Entity must be one of: tasks, projects, notes, events'
        );
      }
      const kind = entity as CsvEntity;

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

      let csv = '';

      if (kind === 'tasks') {
        const tasks = await client.task.findMany({
          where: { workspaceId },
          include: { project: true, subtasks: true },
          orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
        });
        csv = toCsv(
          [
            'Title',
            'Status',
            'Priority',
            'Project',
            'Due Date',
            'Due Time',
            'Labels',
            'Recurrence',
            'Archived',
            'Completed At',
            'Description',
            'Created At',
            'Updated At',
            'ID',
          ],
          tasks.map((task) => {
            const t = serializeTask(task);
            return [
              t.title,
              t.status,
              t.priority,
              t.project?.name ?? '',
              t.dueDate,
              t.dueTime,
              t.tags.join('; '),
              t.recurrence,
              t.archived ? 'yes' : 'no',
              t.completedAt,
              t.description,
              t.createdAt,
              t.updatedAt,
              t.id,
            ];
          })
        );
      } else if (kind === 'projects') {
        const projects = await client.project.findMany({
          where: { workspaceId },
          include: { tasks: { select: { status: true, archived: true } } },
          orderBy: { createdAt: 'asc' },
        });
        csv = toCsv(
          [
            'Name',
            'Status',
            'Progress',
            'Total Tasks',
            'Completed Tasks',
            'Start Date',
            'Target Date',
            'Description',
            'Created At',
            'ID',
          ],
          projects.map((project) => {
            const p = serializeProject(project);
            return [
              p.name,
              p.status,
              `${p.progress}%`,
              p.taskCount,
              p.completedTaskCount,
              p.startDate,
              p.targetDate,
              p.description,
              p.createdAt,
              p.id,
            ];
          })
        );
      } else if (kind === 'notes') {
        const [notes, folders] = await Promise.all([
          client.note.findMany({
            where: { workspaceId },
            include: { project: true },
            orderBy: { updatedAt: 'desc' },
          }),
          client.noteFolder.findMany({
            where: { workspaceId },
            select: { id: true, name: true },
          }),
        ]);
        const folderNames = new Map(folders.map((f) => [f.id, f.name]));
        csv = toCsv(
          [
            'Title',
            'Folder',
            'Project',
            'Labels',
            'Pinned',
            'Archived',
            'Content',
            'Created At',
            'Updated At',
            'ID',
          ],
          notes.map((note) => {
            const n = serializeNote(note);
            return [
              n.title,
              n.folderId ? folderNames.get(n.folderId) ?? '' : '',
              n.project?.name ?? '',
              n.tags.join('; '),
              n.pinned ? 'yes' : 'no',
              n.archived ? 'yes' : 'no',
              n.plainText,
              n.createdAt,
              n.updatedAt,
              n.id,
            ];
          })
        );
      } else {
        const events = await client.calendarEvent.findMany({
          where: { workspaceId },
          include: { project: true },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        });
        csv = toCsv(
          [
            'Title',
            'Date',
            'Start',
            'End',
            'All Day',
            'Location',
            'Project',
            'Description',
            'Created At',
            'ID',
          ],
          events.map((event) => {
            const e = serializeEvent(event);
            return [
              e.title,
              e.date,
              e.startTime,
              e.endTime,
              e.allDay ? 'yes' : 'no',
              e.location,
              e.project?.name ?? '',
              e.description,
              e.createdAt,
              e.id,
            ];
          })
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="deskflow-${kind}-${todayStr()}.csv"`
      );
      res.send(csv);
    })
  );

  /** Dry run: reports exactly what an import would add or skip. */
  router.post(
    '/import/preview',
    asyncHandler(async (req, res) => {
      const payload = backupPayloadSchema.parse(req.body);
      const mode = parseImportMode(req.query.mode);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const existing = await buildExistingIndex(client, workspaceId);
      const plan = buildImportPlan(payload, existing, mode);

      res.json({
        mode,
        replacesExisting: mode === 'replace',
        wouldImport: planImportCounts(plan),
        skipped: plan.skipped,
        unlinkedReferences: plan.unlinkedReferences,
        warnings: plan.warnings,
      });
    })
  );

  router.post(
    '/import',
    asyncHandler(async (req, res) => {
      const payload = backupPayloadSchema.parse(req.body);
      const mode = parseImportMode(req.query.mode);
      const { profile } = await ensureInitialized(client);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      let counts: ImportCounts = emptyCounts();
      let skipped: ImportCounts = emptyCounts();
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
        const existing = await buildExistingIndex(tx, workspaceId);
        const plan = buildImportPlan(payload, existing, mode);
        counts = planImportCounts(plan);
        skipped = plan.skipped;
        unlinkedReferences = plan.unlinkedReferences;

        if (mode === 'replace') {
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
        }

        // Re-map old ids to fresh CUIDs. In merge mode a matching name reuses the
        // existing record instead of creating a second one.
        const projectIdMap = new Map<string, string>();
        for (const { item, existingId } of plan.projects) {
          if (existingId) {
            projectIdMap.set(item.id, existingId);
            continue;
          }
          const created = await tx.project.create({
            data: {
              workspaceId,
              name: item.name,
              description: item.description,
              color: item.color,
              icon: item.icon,
              status: item.status,
              startDate: item.startDate,
              targetDate: item.targetDate,
              isSample: item.isSample,
            },
          });
          projectIdMap.set(item.id, created.id);
        }

        const folderIdMap = new Map<string, string>();
        for (const { item, existingId } of plan.folders) {
          if (existingId) {
            folderIdMap.set(item.id, existingId);
            continue;
          }
          const created = await tx.noteFolder.create({
            data: {
              workspaceId,
              name: item.name,
              color: item.color,
            },
          });
          folderIdMap.set(item.id, created.id);
        }

        for (const t of plan.tasks) {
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

        for (const n of plan.notes) {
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

        for (const e of plan.events) {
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
        title:
          mode === 'merge'
            ? 'Merged workspace from JSON backup'
            : 'Restored workspace from JSON backup',
      });

      res.json({
        imported: true,
        mode,
        counts,
        skipped,
        unlinkedReferences,
      });
    })
  );

  return router;
}
