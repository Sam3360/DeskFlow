import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { ensureInitialized } from '../db.js';
import { asyncHandler } from '../lib/errors.js';
import { serializeProfile, serializeWorkspace } from '../lib/serializers.js';

export function createBootstrapRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const { profile, workspace } = await ensureInitialized(client);
      const workspaces = await client.workspace.findMany({
        orderBy: { createdAt: 'asc' },
      });

      const activeWorkspaceId = profile.activeWorkspaceId ?? workspace.id;
      const sampleCount = await client.task.count({
        where: { workspaceId: activeWorkspaceId, isSample: true },
      });
      const sampleProjects = await client.project.count({
        where: { workspaceId: activeWorkspaceId, isSample: true },
      });

      res.json({
        profile: serializeProfile(profile),
        workspaces: workspaces.map(serializeWorkspace),
        activeWorkspaceId,
        hasSampleData: sampleCount > 0 || sampleProjects > 0,
      });
    })
  );

  return router;
}
