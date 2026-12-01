import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Ensures the local-first single-user profile and initial workspace exist.
 * Does NOT insert duplicate sample data on every launch.
 */
export async function ensureInitialized(client: PrismaClient = prisma) {
  let profile = await client.userProfile.findFirst();
  let workspace = await client.workspace.findFirst({
    orderBy: { createdAt: 'asc' },
  });

  if (!workspace) {
    workspace = await client.workspace.create({
      data: {
        name: 'Personal Workspace',
        description: 'Daily tasks, projects, notes, and schedule',
        icon: 'layers',
        color: '#8B7CFF',
        defaultTaskView: 'list',
        weekStartsOn: 1,
      },
    });
  }

  if (!profile) {
    // No personal identity is seeded: first-run onboarding collects the name
    // (and optional email) so Deskflow never invents a user.
    profile = await client.userProfile.create({
      data: {
        name: '',
        email: '',
        role: 'Workspace Owner',
        avatarColor: '#8B7CFF',
        theme: 'dark',
        accentColor: '#8B7CFF',
        sidebarCollapsed: false,
        onboardingCompleted: false,
        onboardingDismissed: false,
        activeWorkspaceId: workspace.id,
      },
    });
  } else if (!profile.activeWorkspaceId) {
    profile = await client.userProfile.update({
      where: { id: profile.id },
      data: { activeWorkspaceId: workspace.id },
    });
  }

  return { profile, workspace };
}

export async function resolveWorkspaceId(
  client: PrismaClient,
  requestedWorkspaceId?: string | null
): Promise<string> {
  if (requestedWorkspaceId) {
    const existing = await client.workspace.findUnique({
      where: { id: requestedWorkspaceId },
      select: { id: true },
    });
    if (existing) return existing.id;
  }

  const { profile, workspace } = await ensureInitialized(client);
  if (profile.activeWorkspaceId) {
    const active = await client.workspace.findUnique({
      where: { id: profile.activeWorkspaceId },
      select: { id: true },
    });
    if (active) return active.id;
  }
  return workspace.id;
}
