import type {
  AnalyticsData,
  AppNotification,
  BackupPayload,
  CalendarEvent,
  CsvEntity,
  DashboardData,
  ImportMode,
  ImportPreview,
  ImportResult,
  Note,
  NoteFolder,
  NotificationFeed,
  Project,
  SearchResults,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
  UserProfile,
  Workspace,
} from '@shared/types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = 'API_ERROR';
    try {
      const body = await res.json();
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.code) code = body.error.code;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, code, message);
  }

  return (await res.json()) as T;
}

async function requestText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = 'API_ERROR';
    try {
      const body = await res.json();
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.code) code = body.error.code;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, code, message);
  }
  return res.text();
}

function qs(params: Record<string, string | boolean | undefined | null>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, String(v));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  bootstrap: () =>
    request<{
      profile: UserProfile;
      workspaces: Workspace[];
      activeWorkspaceId: string;
      hasSampleData: boolean;
    }>('/api/bootstrap'),

  updateProfile: (data: Partial<UserProfile>) =>
    request<{ profile: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  createWorkspace: (data: Partial<Workspace> & { name: string }) =>
    request<{ workspace: Workspace }>('/api/workspaces', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateWorkspace: (id: string, data: Partial<Workspace>) =>
    request<{ workspace: Workspace }>(`/api/workspaces/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteWorkspace: (id: string) =>
    request<{ deleted: boolean; fallbackWorkspaceId: string | null }>(
      `/api/workspaces/${id}`,
      { method: 'DELETE' }
    ),

  loadSampleData: (workspaceId: string) =>
    request<{ inserted: boolean }>(`/api/workspaces/${workspaceId}/sample-data`, {
      method: 'POST',
    }),

  clearSampleData: (workspaceId: string) =>
    request<{ cleared: boolean }>(`/api/workspaces/${workspaceId}/sample-data`, {
      method: 'DELETE',
    }),

  getDashboard: (workspaceId: string) =>
    request<DashboardData>(`/api/dashboard${qs({ workspaceId })}`),

  // Projects
  getProjects: (workspaceId: string, status?: string) =>
    request<{ projects: Project[] }>(`/api/projects${qs({ workspaceId, status })}`),

  getProject: (id: string) =>
    request<{ project: Project; tasks: Task[]; notes: Note[] }>(`/api/projects/${id}`),

  createProject: (data: Record<string, unknown>) =>
    request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProject: (id: string, data: Record<string, unknown>) =>
    request<{ project: Project }>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteProject: (id: string) =>
    request<{ deleted: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (params: {
    workspaceId: string;
    status?: string;
    priority?: string;
    projectId?: string;
    search?: string;
    sortBy?: string;
    sortDir?: string;
    due?: string;
    tag?: string;
    archived?: boolean;
  }) => request<{ tasks: Task[] }>(`/api/tasks${qs(params)}`),

  createTask: (data: Record<string, unknown>) =>
    request<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateTask: (id: string, data: Record<string, unknown>) =>
    request<{ task: Task; nextOccurrence: Task | null }>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  duplicateTask: (id: string) =>
    request<{ task: Task }>(`/api/tasks/${id}/duplicate`, { method: 'POST' }),

  deleteTask: (id: string) =>
    request<{ deleted: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  bulkUpdateTasks: (data: {
    ids: string[];
    status?: TaskStatus;
    priority?: TaskPriority;
    projectId?: string | null;
    delete?: boolean;
  }) =>
    request<{ tasks?: Task[]; deletedCount?: number }>('/api/tasks/bulk', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reorderTasks: (data: { workspaceId?: string; status: TaskStatus; orderedIds: string[] }) =>
    request<{ tasks: Task[]; nextOccurrences: Task[] }>('/api/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  addSubtask: (taskId: string, title: string) =>
    request<{ subtask: Subtask }>(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),

  updateSubtask: (
    taskId: string,
    subtaskId: string,
    data: { title?: string; completed?: boolean }
  ) =>
    request<{ subtask: Subtask }>(`/api/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteSubtask: (taskId: string, subtaskId: string) =>
    request<{ deleted: boolean }>(`/api/tasks/${taskId}/subtasks/${subtaskId}`, {
      method: 'DELETE',
    }),

  // Notes & Folders
  getNoteFolders: (workspaceId: string) =>
    request<{ folders: NoteFolder[] }>(`/api/notes/folders${qs({ workspaceId })}`),

  createNoteFolder: (data: { workspaceId: string; name: string; color?: string }) =>
    request<{ folder: NoteFolder }>('/api/notes/folders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteNoteFolder: (id: string) =>
    request<{ deleted: boolean }>(`/api/notes/folders/${id}`, { method: 'DELETE' }),

  getNotes: (params: {
    workspaceId: string;
    folderId?: string;
    projectId?: string;
    archived?: boolean;
    search?: string;
  }) => request<{ notes: Note[] }>(`/api/notes${qs(params)}`),

  createNote: (data: Record<string, unknown>) =>
    request<{ note: Note }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateNote: (id: string, data: Record<string, unknown>) =>
    request<{ note: Note }>(`/api/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteNote: (id: string) =>
    request<{ deleted: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  // Events
  getEvents: (params: { workspaceId: string; start?: string; end?: string }) =>
    request<{ events: CalendarEvent[] }>(`/api/events${qs(params)}`),

  createEvent: (data: Record<string, unknown>) =>
    request<{ event: CalendarEvent }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateEvent: (id: string, data: Record<string, unknown>) =>
    request<{ event: CalendarEvent }>(`/api/events/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteEvent: (id: string) =>
    request<{ deleted: boolean }>(`/api/events/${id}`, { method: 'DELETE' }),

  // Analytics & Search
  getAnalytics: (workspaceId: string, range: '7d' | '30d' | '90d' | 'all') =>
    request<AnalyticsData>(`/api/analytics${qs({ workspaceId, range })}`),

  search: (workspaceId: string, q: string) =>
    request<SearchResults>(`/api/search${qs({ workspaceId, q })}`),

  // Data Export & Import
  exportData: (workspaceId: string) =>
    request<BackupPayload>(`/api/data/export${qs({ workspaceId })}`),

  importData: (
    workspaceId: string,
    payload: unknown,
    mode: ImportMode = 'replace'
  ) =>
    request<ImportResult>(`/api/data/import${qs({ workspaceId, mode })}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  previewImport: (workspaceId: string, payload: unknown, mode: ImportMode) =>
    request<ImportPreview>(
      `/api/data/import/preview${qs({ workspaceId, mode })}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  exportCsv: (workspaceId: string, entity: CsvEntity) =>
    requestText(`/api/data/export/csv${qs({ workspaceId, entity })}`),

  // Notifications
  getNotifications: (workspaceId: string) =>
    request<NotificationFeed>(`/api/notifications${qs({ workspaceId })}`),

  markNotificationRead: (id: string, workspaceId: string) =>
    request<{ notification: AppNotification }>(
      `/api/notifications/${id}/read${qs({ workspaceId })}`,
      { method: 'PATCH' }
    ),

  markAllNotificationsRead: (workspaceId: string) =>
    request<{ updatedCount: number }>(
      `/api/notifications/read-all${qs({ workspaceId })}`,
      { method: 'POST' }
    ),

  deleteNotification: (id: string, workspaceId: string) =>
    request<{ deleted: boolean }>(`/api/notifications/${id}${qs({ workspaceId })}`, {
      method: 'DELETE',
    }),

  clearNotifications: (workspaceId: string) =>
    request<{ deletedCount: number }>(`/api/notifications${qs({ workspaceId })}`, {
      method: 'DELETE',
    }),
};
