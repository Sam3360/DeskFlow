import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { resolveWorkspaceId } from '../db.js';
import { asyncHandler, paramStr } from '../lib/errors.js';
import { serializeNotification } from '../lib/serializers.js';
import { syncNotifications } from '../lib/notifications.js';

export function createNotificationsRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      await syncNotifications(client, workspaceId);

      const [notifications, unreadCount] = await Promise.all([
        client.notification.findMany({
          where: { workspaceId },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        client.notification.count({ where: { workspaceId, read: false } }),
      ]);

      res.json({
        notifications: notifications.map(serializeNotification),
        unreadCount,
      });
    })
  );

  router.patch(
    '/:id/read',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );

      const existing = await client.notification.findFirst({
        where: { id, workspaceId },
      });
      if (!existing) {
        res.status(404).json({
          error: { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' },
        });
        return;
      }

      const updated = await client.notification.update({
        where: { id: existing.id },
        data: { read: true },
      });
      res.json({ notification: serializeNotification(updated) });
    })
  );

  router.post(
    '/read-all',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );
      const result = await client.notification.updateMany({
        where: { workspaceId, read: false },
        data: { read: true },
      });
      res.json({ updatedCount: result.count });
    })
  );

  router.delete(
    '/',
    asyncHandler(async (req, res) => {
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );
      const result = await client.notification.deleteMany({ where: { workspaceId } });
      res.json({ deletedCount: result.count });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const workspaceId = await resolveWorkspaceId(
        client,
        typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null
      );
      const result = await client.notification.deleteMany({
        where: { id, workspaceId },
      });
      if (result.count === 0) {
        res.status(404).json({
          error: { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' },
        });
        return;
      }
      res.json({ deleted: true });
    })
  );

  return router;
}
