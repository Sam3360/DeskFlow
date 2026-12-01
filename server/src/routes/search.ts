import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { resolveWorkspaceId } from '../db.js';
import { asyncHandler } from '../lib/errors.js';
import {
  serializeEvent,
  serializeNote,
  serializeProject,
  serializeTask,
} from '../lib/serializers.js';

export function createSearchRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        res.json({ query: '', tasks: [], projects: [], notes: [], events: [] });
        return;
      }

      const needle = q.toLowerCase();

      const [tasks, projects, notes, events] = await Promise.all([
        client.task.findMany({
          where: { workspaceId, archived: false },
          include: { project: true, subtasks: true },
          orderBy: { updatedAt: 'desc' },
        }),
        client.project.findMany({
          where: { workspaceId },
          include: { tasks: { select: { status: true, archived: true } } },
          orderBy: { updatedAt: 'desc' },
        }),
        client.note.findMany({
          where: { workspaceId, archived: false },
          include: { project: true },
          orderBy: { updatedAt: 'desc' },
        }),
        client.calendarEvent.findMany({
          where: { workspaceId },
          include: { project: true },
          orderBy: { date: 'asc' },
        }),
      ]);

      const matchedTasks = tasks
        .map(serializeTask)
        .filter(
          (t) =>
            t.title.toLowerCase().includes(needle) ||
            t.description.toLowerCase().includes(needle) ||
            t.tags.some((tag) => tag.toLowerCase().includes(needle))
        )
        .slice(0, 12);

      const matchedProjects = projects
        .map(serializeProject)
        .filter(
          (p) =>
            p.name.toLowerCase().includes(needle) ||
            p.description.toLowerCase().includes(needle)
        )
        .slice(0, 8);

      const matchedNotes = notes
        .map(serializeNote)
        .filter(
          (n) =>
            n.title.toLowerCase().includes(needle) ||
            n.plainText.toLowerCase().includes(needle) ||
            n.tags.some((tag) => tag.toLowerCase().includes(needle))
        )
        .slice(0, 8);

      const matchedEvents = events
        .map(serializeEvent)
        .filter(
          (e) =>
            e.title.toLowerCase().includes(needle) ||
            e.description.toLowerCase().includes(needle) ||
            e.location.toLowerCase().includes(needle)
        )
        .slice(0, 8);

      res.json({
        query: q,
        tasks: matchedTasks,
        projects: matchedProjects,
        notes: matchedNotes,
        events: matchedEvents,
      });
    })
  );

  return router;
}
