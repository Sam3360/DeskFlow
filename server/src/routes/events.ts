import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  createEventSchema,
  updateEventSchema,
} from '../../../shared/schemas.js';
import { resolveWorkspaceId } from '../db.js';
import { logActivity } from '../lib/activity.js';
import { AppError, asyncHandler, paramStr } from '../lib/errors.js';
import { serializeEvent } from '../lib/serializers.js';

export function createEventsRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const start =
        typeof req.query.start === 'string' ? req.query.start : undefined;
      const end = typeof req.query.end === 'string' ? req.query.end : undefined;

      const events = await client.calendarEvent.findMany({
        where: {
          workspaceId,
          ...(start || end
            ? {
                date: {
                  ...(start ? { gte: start } : {}),
                  ...(end ? { lte: end } : {}),
                },
              }
            : {}),
        },
        include: { project: true },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      });

      res.json({ events: events.map(serializeEvent) });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createEventSchema.parse(req.body);
      const workspaceId = await resolveWorkspaceId(client, input.workspaceId);

      const event = await client.calendarEvent.create({
        data: {
          workspaceId,
          projectId: input.projectId ?? null,
          title: input.title,
          description: input.description,
          date: input.date,
          startTime: input.allDay ? null : input.startTime ?? null,
          endTime: input.allDay ? null : input.endTime ?? null,
          allDay: input.allDay,
          color: input.color,
          location: input.location,
        },
        include: { project: true },
      });

      await logActivity(client, {
        workspaceId,
        entityType: 'EVENT',
        entityId: event.id,
        action: 'CREATED',
        title: event.title,
      });

      res.status(201).json({ event: serializeEvent(event) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateEventSchema.parse(req.body);
      const existing = await client.calendarEvent.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Calendar event not found');
      }

      const { workspaceId: _ws, ...data } = input;
      if (data.allDay === true) {
        data.startTime = null;
        data.endTime = null;
      }

      const updated = await client.calendarEvent.update({
        where: { id: existing.id },
        data,
        include: { project: true },
      });

      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'EVENT',
        entityId: updated.id,
        action: 'UPDATED',
        title: updated.title,
      });

      res.json({ event: serializeEvent(updated) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const existing = await client.calendarEvent.findUnique({
        where: { id },
      });
      if (!existing) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Calendar event not found');
      }

      await client.calendarEvent.delete({ where: { id: existing.id } });
      await logActivity(client, {
        workspaceId: existing.workspaceId,
        entityType: 'EVENT',
        entityId: existing.id,
        action: 'DELETED',
        title: existing.title,
      });

      res.json({ deleted: true });
    })
  );

  return router;
}
