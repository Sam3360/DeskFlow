export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ProjectStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ThemePreference = 'dark' | 'light' | 'system';
export type TaskViewMode = 'list' | 'grid' | 'kanban';
export type RecurrenceRule = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type NotificationType = 'DUE_SOON' | 'OVERDUE' | 'REMINDER';
export type ActivityEntityType = 'TASK' | 'PROJECT' | 'NOTE' | 'EVENT' | 'WORKSPACE';
export type ActivityAction = 'CREATED' | 'UPDATED' | 'COMPLETED' | 'REOPENED' | 'DELETED' | 'ARCHIVED';
export type ImportMode = 'replace' | 'merge';
export type CsvEntity = 'tasks' | 'projects' | 'notes' | 'events';

export interface ImportCounts {
  projects: number;
  noteFolders: number;
  tasks: number;
  notes: number;
  events: number;
}

export interface ImportPreview {
  mode: ImportMode;
  replacesExisting: boolean;
  wouldImport: ImportCounts;
  skipped: ImportCounts;
  unlinkedReferences: number;
  warnings: string[];
}

export interface ImportResult {
  imported: boolean;
  mode: ImportMode;
  counts: ImportCounts;
  skipped: ImportCounts;
  unlinkedReferences: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarColor: string;
  theme: ThemePreference;
  accentColor: string;
  sidebarCollapsed: boolean;
  dateFormat: 'MMM_D' | 'D_MMM' | 'ISO' | 'WEEKDAY';
  defaultTaskPriority: TaskPriority;
  notificationsEnabled: boolean;
  notifyDueSoon: boolean;
  notifyOverdue: boolean;
  onboardingCompleted: boolean;
  onboardingDismissed: boolean;
  activeWorkspaceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  defaultTaskView: TaskViewMode;
  weekStartsOn: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  color: string;
  icon: string;
  status: ProjectStatus;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  status: ProjectStatus;
  startDate: string | null;
  targetDate: string | null;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
  completedTaskCount: number;
  progress: number;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
  createdAt: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  projectId: string | null;
  project: ProjectSummary | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
  tags: string[];
  position: number;
  recurrence: RecurrenceRule;
  seriesId: string | null;
  archived: boolean;
  completedAt: string | null;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
}

export interface AppNotification {
  id: string;
  workspaceId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: 'TASK' | 'EVENT';
  entityId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationFeed {
  notifications: AppNotification[];
  unreadCount: number;
}

export interface NoteFolder {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
  noteCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  workspaceId: string;
  folderId: string | null;
  projectId: string | null;
  project: ProjectSummary | null;
  title: string;
  content: Record<string, unknown>;
  plainText: string;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  workspaceId: string;
  projectId: string | null;
  project: ProjectSummary | null;
  title: string;
  description: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  color: string;
  location: string;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  workspaceId: string;
  entityType: ActivityEntityType;
  entityId: string;
  action: ActivityAction;
  title: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DashboardData {
  stats: {
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    activeProjects: number;
    completionRate: number;
  };
  todayTasks: Task[];
  upcomingDeadlines: Task[];
  projectProgress: Project[];
  recentNotes: Note[];
  weekOverview: {
    completedThisWeek: number;
    createdThisWeek: number;
    dueThisWeek: number;
    activeStreakDays: number;
  };
  recentActivity: ActivityLog[];
  hasSampleData: boolean;
}

export interface AnalyticsTrendPoint {
  date: string;
  label: string;
  created: number;
  completed: number;
}

export interface AnalyticsData {
  range: '7d' | '30d' | '90d' | 'all';
  summary: {
    totalTasks: number;
    completedTasks: number;
    completionRate: number;
    overdueTasks: number;
    weeklyCompleted: number;
    monthlyCompleted: number;
  };
  trend: AnalyticsTrendPoint[];
  byPriority: Array<{ priority: TaskPriority; count: number }>;
  byStatus: Array<{ status: TaskStatus; count: number }>;
  projectProgress: Array<{
    id: string;
    name: string;
    color: string;
    total: number;
    completed: number;
    progress: number;
  }>;
}

export interface SearchResults {
  query: string;
  tasks: Task[];
  projects: Project[];
  notes: Note[];
  events: CalendarEvent[];
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: 'deskflow';
  profile: {
    name: string;
    email: string;
    role: string;
    avatarColor: string;
    theme: ThemePreference;
    accentColor: string;
    sidebarCollapsed: boolean;
  };
  workspace: {
    name: string;
    description: string;
    icon: string;
    color: string;
    defaultTaskView: TaskViewMode;
    weekStartsOn: number;
  };
  projects: Array<{
    id: string;
    name: string;
    description: string;
    color: string;
    icon: string;
    status: ProjectStatus;
    startDate: string | null;
    targetDate: string | null;
    isSample: boolean;
    createdAt?: string;
    updatedAt?: string;
  }>;
  tasks: Array<{
    id: string;
    projectId: string | null;
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string | null;
    dueTime: string | null;
    tags: string[];
    position: number;
    recurrence: RecurrenceRule;
    completedAt: string | null;
    isSample: boolean;
    createdAt?: string;
    updatedAt?: string;
    subtasks: Array<{
      id: string;
      title: string;
      completed: boolean;
      position: number;
    }>;
  }>;
  noteFolders: Array<{
    id: string;
    name: string;
    color: string;
  }>;
  notes: Array<{
    id: string;
    folderId: string | null;
    projectId: string | null;
    title: string;
    content: Record<string, unknown>;
    plainText: string;
    tags: string[];
    pinned: boolean;
    archived: boolean;
    isSample: boolean;
    createdAt?: string;
    updatedAt?: string;
  }>;
  events: Array<{
    id: string;
    projectId: string | null;
    title: string;
    description: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    allDay: boolean;
    color: string;
    location: string;
    isSample: boolean;
    createdAt?: string;
    updatedAt?: string;
  }>;
}
