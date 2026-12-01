import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from '../../../shared/schemas.js';
import { ensureInitialized } from '../db.js';
import { AppError, asyncHandler, paramStr } from '../lib/errors.js';
import { clearSampleData, seedSampleData } from '../lib/sampleData.js';
import { serializeWorkspace } from '../lib/serializers.js';

export function createWorkspacesRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      await ensureInitialized(client);
      const workspaces = await client.workspace.findMany({
        orderBy: { createdAt: 'asc' },
      });
      res.json({ workspaces: workspaces.map(serializeWorkspace) });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = createWorkspaceSchema.parse(req.body);
      const workspace = await client.workspace.create({
        data: input,
      });
      res.status(201).json({ workspace: serializeWorkspace(workspace) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const input = updateWorkspaceSchema.parse(req.body);
      const workspace = await client.workspace.update({
        where: { id },
        data: input,
      });
      res.json({ workspace: serializeWorkspace(workspace) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const count = await client.workspace.count();
      if (count <= 1) {
        throw new AppError(
          400,
          'LAST_WORKSPACE',
          'Cannot delete the only remaining workspace'
        );
      }
      await client.workspace.delete({ where: { id } });
      const fallback = await client.workspace.findFirst({
        orderBy: { createdAt: 'asc' },
      });
      const profile = await client.userProfile.findFirst();
      if (profile && profile.activeWorkspaceId === id && fallback) {
        await client.userProfile.update({
          where: { id: profile.id },
          data: { activeWorkspaceId: fallback.id },
        });
      }
      res.json({ deleted: true, fallbackWorkspaceId: fallback?.id ?? null });
    })
  );

  router.post(
    '/:id/sample-data',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const ws = await client.workspace.findUnique({ where: { id } });
      if (!ws) {
        throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
      }
      const result = await seedSampleData(client, ws.id);
      res.json(result);
    })
  );

  router.delete(
    '/:id/sample-data',
    asyncHandler(async (req, res) => {
      const id = paramStr(req.params.id);
      const ws = await client.workspace.findUnique({ where: { id } });
      if (!ws) {
        throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
      }
      await clearSampleData(client, ws.id);
      res.json({ cleared: true });
    })
  );

  return router;
}
