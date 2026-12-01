import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  createNoteFolderSchema,
  createNoteSchema,
  updateNoteFolderSchema,
  updateNoteSchema,
} from '../../../shared/schemas.js';
import { resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { AppError, asyncHandler, paramStr } from '../lib/errors.js';
import { serializeNote, serializeNoteFolder } from '../lib/serializers.js';

export function createNotesRouter(client: PrismaClient) {
  const router = Router();

  // Folders
  router.get(
    '/folders',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const folders = await client.noteFolder.findMany({
        where: { workspaceId },
        include: {
          _count: { select: { notes: true } },
        },
        orderBy: { name: 'asc' },
      });

      res.json({ folders: folders.map(serializeNoteFolder) });
    })
  );

  router.post(
    '/folders',
    asyncHandler(async (req, res) => {
      const input = createNoteFolderSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      const folder = await client.noteFolder.create({
        data: {
          workspaceId,
          name: input.name,
          color: input.color,
        },
        include: { _count: { select: { notes: true } } },
      });

      res.status(201).json({ folder: serializeNoteFolder(folder) });
    })
  );

  router.patch(
    '/folders/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateNoteFolderSchema.parse(req.body);
      const { workspaceId: _ws, ...data } = input;
      const folder = await client.noteFolder.update({
        where: { id },
        data,
        include: { _count: { select: { notes: true } } },
      });
      res.json({ folder: serializeNoteFolder(folder) });
    })
  );

  router.delete(
    '/folders/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      await client.noteFolder.delete({ where: { id } });
      res.json({ deleted: true });
    })
  );

  // Notes
  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const folderId =
        typeof req.query.folderId === 'string' && req.query.folderId !== 'ALL'
          ? req.query.folderId
          : undefined;
      const projectId =
        typeof req.query.projectId === 'string' && req.query.projectId !== 'ALL'
          ? req.query.projectId
          : undefined;
      const archived =
        req.query.archived === 'true'
          ? true
          : req.query.archived === 'false'
          ? false
          : undefined;
      const search =
        typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

      const notes = await client.note.findMany({
        where: {
          workspaceId,
          ...(archived !== undefined ? { archived } : {}),
          ...(folderId === 'NONE'
            ? { folderId: null }
            : folderId
            ? { folderId }
            : {}),
          ...(projectId ? { projectId } : {}),
        },
        include: { project: true },
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
      });

      let serialized = notes.map(serializeNote);
      if (search) {
        serialized = serialized.filter(
          (n) =>
            n.title.toLowerCase().includes(search) ||
            n.plainText.toLowerCase().includes(search) ||
            n.tags.some((t) => t.toLowerCase().includes(search))
        );
      }

      res.json({ notes: serialized });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createNoteSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      const note = await client.note.create({
        data: {
          workspaceId,
          folderId: input.folderId ?? null,
          projectId: input.projectId ?? null,
          title: input.title,
          content: JSON.stringify(input.content),
          plainText: input.plainText,
          tags: JSON.stringify(input.tags),
          pinned: input.pinned,
          archived: input.archived,
        },
        include: { project: true },
      });

      await logActivity(client, {
        workspaceId,
        entityType: 'NOTE',
        entityId: note.id,
        action: 'CREATED',
        title: note.title,
      });

      res.status(201).json({ note: serializeNote(note) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateNoteSchema.parse(req.body);
      const existing = await client.note.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
      }

      const data: Record<string, unknown> = {};
      if (input.folderId !== undefined) data.folderId = input.folderId;
      if (input.projectId !== undefined) data.projectId = input.projectId;
      if (input.title !== undefined) data.title = input.title;
      if (input.content !== undefined) data.content = JSON.stringify(input.content);
      if (input.plainText !== undefined) data.plainText = input.plainText;
      if (input.tags !== undefined) data.tags = JSON.stringify(input.tags);
      if (input.pinned !== undefined) data.pinned = input.pinned;
      if (input.archived !== undefined) data.archived = input.archived;

      const updated = await client.note.update({
        where: { id: existing.id },
        data,
        include: { project: true },
      });

      if (input.archived === true && !existing.archived) {
        await logActivity(client, {
          workspaceId: existing.workspaceId,
          entityType: 'NOTE',
          entityId: updated.id,
          action: 'ARCHIVED',
          title: updated.title,
        });
      }

      res.json({ note: serializeNote(updated) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const existing = await client.note.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
      }

      await client.note.delete({ where: { id: existing.id } });
      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'NOTE',
        entityId: existing.id,
        action: 'DELETED',
        title: existing.title,
      });

      res.json({ deleted: true });
    })
  );

  return router;
}
