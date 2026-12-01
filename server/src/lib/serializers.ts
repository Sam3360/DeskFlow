import type {
  ActivityLog as PrismaActivityLog,
  CalendarEvent as PrismaCalendarEvent,
  Note as PrismaNote,
  NoteFolder as PrismaNoteFolder,
  Notification as PrismaNotification,
  Project as PrismaProject,
  Subtask as PrismaSubtask,
  Task as PrismaTask,
  UserProfile as PrismaUserProfile,
  Workspace as PrismaWorkspace,
} from '@prisma/client';
import type {
  ActivityAction,
  ActivityEntityType,
  ActivityLog,
  AppNotification,
  CalendarEvent,
  Note,
  NoteFolder,
  Project,
  ProjectStatus,
  ProjectSummary,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
  TaskViewMode,
  ThemePreference,
  UserProfile,
  Workspace,
} from '../../../shared/types.js';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function serializeProfile(p: PrismaUserProfile): UserProfile {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    role: p.role,
    avatarColor: p.avatarColor,
    theme: p.theme as ThemePreference,
    accentColor: p.accentColor,
    sidebarCollapsed: p.sidebarCollapsed,
    dateFormat: p.dateFormat as UserProfile['dateFormat'],
    defaultTaskPriority: p.defaultTaskPriority as TaskPriority,
    notificationsEnabled: p.notificationsEnabled,
    notifyDueSoon: p.notifyDueSoon,
    notifyOverdue: p.notifyOverdue,
    onboardingCompleted: p.onboardingCompleted,
    onboardingDismissed: p.onboardingDismissed,
    activeWorkspaceId: p.activeWorkspaceId,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function serializeWorkspace(w: PrismaWorkspace): Workspace {
  return {
    id: w.id,
    name: w.name,
    description: w.description,
    icon: w.icon,
    color: w.color,
    defaultTaskView: w.defaultTaskView as TaskViewMode,
    weekStartsOn: w.weekStartsOn,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

export function serializeProjectSummary(
  p: PrismaProject | null | undefined
): ProjectSummary | null {
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    icon: p.icon,
    status: p.status as ProjectStatus,
  };
}

export function serializeProject(
  p: PrismaProject & { tasks?: Array<{ status: string; archived?: boolean }> }
): Project {
  // Archived and cancelled tasks are not active work, so they do not skew progress
  const activeTasks = (p.tasks ?? []).filter(
    (t) => t.status !== 'CANCELLED' && !t.archived
  );
  const taskCount = activeTasks.length;
  const completedTaskCount = activeTasks.filter((t) => t.status === 'DONE').length;
  const progress =
    taskCount === 0 ? 0 : Math.round((completedTaskCount / taskCount) * 100);

  return {
    id: p.id,
    workspaceId: p.workspaceId,
    name: p.name,
    description: p.description,
    color: p.color,
    icon: p.icon,
    status: p.status as ProjectStatus,
    startDate: p.startDate,
    targetDate: p.targetDate,
    isSample: p.isSample,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    taskCount,
    completedTaskCount,
    progress,
  };
}

export function serializeSubtask(s: PrismaSubtask): Subtask {
  return {
    id: s.id,
    taskId: s.taskId,
    title: s.title,
    completed: s.completed,
    position: s.position,
    createdAt: s.createdAt.toISOString(),
  };
}

export function serializeTask(
  t: PrismaTask & {
    project?: PrismaProject | null;
    subtasks?: PrismaSubtask[];
  }
): Task {
  return {
    id: t.id,
    workspaceId: t.workspaceId,
    projectId: t.projectId,
    project: serializeProjectSummary(t.project),
    title: t.title,
    description: t.description,
    status: t.status as TaskStatus,
    priority: t.priority as TaskPriority,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    tags: safeJsonParse<string[]>(t.tags, []),
    position: t.position,
    recurrence: t.recurrence as Task['recurrence'],
    seriesId: t.seriesId,
    archived: t.archived,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    isSample: t.isSample,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    subtasks: (t.subtasks ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map(serializeSubtask),
  };
}

export function serializeNoteFolder(
  f: PrismaNoteFolder & { _count?: { notes: number } }
): NoteFolder {
  return {
    id: f.id,
    workspaceId: f.workspaceId,
    name: f.name,
    color: f.color,
    noteCount: f._count?.notes,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

export function serializeNote(
  n: PrismaNote & { project?: PrismaProject | null }
): Note {
  return {
    id: n.id,
    workspaceId: n.workspaceId,
    folderId: n.folderId,
    projectId: n.projectId,
    project: serializeProjectSummary(n.project),
    title: n.title,
    content: safeJsonParse<Record<string, unknown>>(n.content, {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    }),
    plainText: n.plainText,
    tags: safeJsonParse<string[]>(n.tags, []),
    pinned: n.pinned,
    archived: n.archived,
    isSample: n.isSample,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

export function serializeEvent(
  e: PrismaCalendarEvent & { project?: PrismaProject | null }
): CalendarEvent {
  return {
    id: e.id,
    workspaceId: e.workspaceId,
    projectId: e.projectId,
    project: serializeProjectSummary(e.project),
    title: e.title,
    description: e.description,
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    allDay: e.allDay,
    color: e.color,
    location: e.location,
    isSample: e.isSample,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export function serializeNotification(
  n: PrismaNotification
): AppNotification {
  return {
    id: n.id,
    workspaceId: n.workspaceId,
    type: n.type as AppNotification['type'],
    title: n.title,
    message: n.message,
    entityType: n.entityType as AppNotification['entityType'],
    entityId: n.entityId,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  };
}

export function serializeActivity(a: PrismaActivityLog): ActivityLog {
  return {
    id: a.id,
    workspaceId: a.workspaceId,
    entityType: a.entityType as ActivityEntityType,
    entityId: a.entityId,
    action: a.action as ActivityAction,
    title: a.title,
    metadata: safeJsonParse<Record<string, unknown>>(a.metadata, {}),
    createdAt: a.createdAt.toISOString(),
  };
}
