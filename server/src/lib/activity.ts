import type { PrismaClient } from '@prisma/client';
import type { ActivityAction, ActivityEntityType } from '../../../shared/types.js';

export async function logActivity(
  client: PrismaClient,
  params: {
    workspaceId: string;
    entityType: ActivityEntityType;
    entityId: string;
    action: ActivityAction;
    title: string;
    metadata?: Record<string, unknown>;
  }
) {
  await client.activityLog.create({
    data: {
      workspaceId: params.workspaceId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      title: params.title,
      metadata: JSON.stringify(params.metadata ?? {}),
    },
  });
}
