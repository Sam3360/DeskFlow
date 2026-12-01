import type { ProjectStatus, TaskPriority, TaskStatus } from '@shared/types';

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; dotColor: string; badgeClass: string }
> = {
  BACKLOG: {
    label: 'Backlog',
    dotColor: '#68707D',
    badgeClass: 'bg-elevated text-text-secondary border-border',
  },
  TODO: {
    label: 'Todo',
    dotColor: '#38BDF8',
    badgeClass: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    dotColor: '#F59E0B',
    badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  DONE: {
    label: 'Done',
    dotColor: '#22C55E',
    badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  CANCELLED: {
    label: 'Cancelled',
    dotColor: '#64748B',
    badgeClass: 'bg-elevated text-text-muted border-border',
  },
};

export const KANBAN_COLUMNS: TaskStatus[] = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'DONE',
];

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; color: string; badgeClass: string }
> = {
  LOW: {
    label: 'Low',
    color: '#64748B',
    badgeClass: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  },
  MEDIUM: {
    label: 'Medium',
    color: '#38BDF8',
    badgeClass: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  HIGH: {
    label: 'High',
    color: '#F59E0B',
    badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  URGENT: {
    label: 'Urgent',
    color: '#EF4444',
    badgeClass: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  },
};

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string }
> = {
  ACTIVE: {
    label: 'Active',
    badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  ON_HOLD: {
    label: 'On Hold',
    badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  ARCHIVED: {
    label: 'Archived',
    badgeClass: 'bg-elevated text-text-muted border-border',
  },
};

export const ACCENT_COLORS = [
  { name: 'Violet', hex: '#8B7CFF' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Sky', hex: '#38BDF8' },
  { name: 'Emerald', hex: '#22C55E' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Rose', hex: '#F43F5E' },
];

export const PROJECT_ICONS = [
  'folder',
  'rocket',
  'palette',
  'code',
  'book-open',
  'briefcase',
  'sparkles',
  'target',
] as const;
