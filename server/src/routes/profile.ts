import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { updateProfileSchema } from '../../../shared/schemas.js';
import { ensureInitialized } from '../db.js';
import { AppError, asyncHandler } from '../lib/errors.js';
import { serializeProfile } from '../lib/serializers.js';

export function createProfileRouter(client: PrismaClient) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const { profile } = await ensureInitialized(client);
      res.json({ profile: serializeProfile(profile) });
    })
  );

  router.patch(
    '/',
    asyncHandler(async (req, res) => {
      const input = updateProfileSchema.parse(req.body);
      const { profile } = await ensureInitialized(client);

      if (input.activeWorkspaceId) {
        const ws = await client.workspace.findUnique({
          where: { id: input.activeWorkspaceId },
        });
        if (!ws) {
          throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found');
        }
      }

      const updated = await client.userProfile.update({
        where: { id: profile.id },
        data: input,
      });

      res.json({ profile: serializeProfile(updated) });
    })
  );

  return router;
}
