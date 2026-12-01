import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Layers,
  ListTodo,
  Plus,
} from 'lucide-react';
import {
  addDays,
  formatDisplayDate,
  formatTime12h,
  getGreeting,
  isOverdue,
  todayStr,
} from '@shared/dates';
import type { DashboardData, Note, Project, Task } from '@shared/types';
import { api } from '@/lib/api';
import { TASK_PRIORITY_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProjectIcon } from '@/components/ui/ProjectIcon';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';

function getUrgencyBadge(dueDate: string | null, status: string) {
  if (!dueDate) return null;
  const today = todayStr();
  if (isOverdue(dueDate, status, today)) {
    return { label: 'Overdue', className: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
  }
  if (dueDate === today) {
    return { label: 'Due Today', className: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
  }
  if (dueDate === addDays(today, 1)) {
    return { label: 'Tomorrow', className: 'bg-sky-500/15 text-sky-400 border-sky-500/30' };
  }
  return {
    label: formatDisplayDate(dueDate),
    className: 'bg-elevated text-text-secondary border-border',
  };
}

export function OverviewPage() {
  const navigate = useNavigate();
  const {
    profile,
    activeWorkspace,
    activeWorkspaceId,
    dataVersion,
    bumpDataVersion,
    openQuickTask,
    setQuickProjectOpen,
    notify,
  } = useDeskflow();

  const greetingName = profile?.name?.trim().split(/\s+/)[0] || 'there';

  const [data, setData] = useState<DashboardData | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const [dash, projRes] = await Promise.all([
        api.getDashboard(activeWorkspaceId),
        api.getProjects(activeWorkspaceId),
      ]);
      setData(dash);
      setProjects(projRes.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, notify]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleToggleTask = async (task: Task) => {
    const nextStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await api.updateTask(task.id, { status: nextStatus });
      notify('success', nextStatus === 'DONE' ? 'Task completed' : 'Task reopened');
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update task');
    }
  };

  const handleQuickCreateNote = async () => {
    try {
      const { note } = await api.createNote({
        workspaceId: activeWorkspaceId,
        title: 'Untitled Note',
      });
      bumpDataVersion();
      navigate(`/notes?noteId=${note.id}`);
    } catch {
      notify('error', 'Failed to create note');
    }
  };

  if (loading || !data) {
    return <PageSkeleton />;
  }

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const summaryText =
    data.stats.totalTasks === 0
      ? 'Your workspace is clear. Add a task or project to get started.'
      : `${data.stats.completionRate}% overall completion · ${data.todayTasks.length} scheduled for today${
          data.stats.overdueTasks > 0
            ? ` · ${data.stats.overdueTasks} overdue`
            : ''
        }`;

  const statCards = [
    {
      label: 'Total Tasks',
      value: data.stats.totalTasks,
      icon: Layers,
      accent: 'text-text-primary',
    },
    {
      label: 'Completed',
      value: data.stats.completedTasks,
      icon: CheckCircle2,
      accent: 'text-emerald-400',
    },
    {
      label: 'Pending',
      value: data.stats.pendingTasks,
      icon: ListTodo,
      accent: 'text-sky-400',
    },
    {
      label: 'Overdue',
      value: data.stats.overdueTasks,
      icon: AlertCircle,
      accent: data.stats.overdueTasks > 0 ? 'text-rose-400' : 'text-text-secondary',
    },
    {
      label: 'Active Projects',
      value: data.stats.activeProjects,
      icon: FolderKanban,
      accent: 'text-accent',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-text-muted uppercase tracking-wider">
            {formattedDate}
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary mt-1">
            {getGreeting()}, {greetingName}
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">{summaryText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => openQuickTask()}>
            <Plus className="w-3.5 h-3.5" />
            New Task
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setQuickProjectOpen(true)}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            New Project
          </Button>
          <Button variant="secondary" size="sm" onClick={handleQuickCreateNote}>
            <FileText className="w-3.5 h-3.5" />
            New Note
          </Button>
        </div>
      </div>

      {/* Statistics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl bg-surface border border-border p-4 shadow-df-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <p className={`text-2xl font-semibold mt-2 tabular-nums ${card.accent}`}>
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Weekly overview + Recent notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <h3 className="text-sm font-semibold text-text-primary">This Week</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Completed, created, and due in {activeWorkspace?.name ?? 'this workspace'}
          </p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            {[
              { label: 'Completed', value: data.weekOverview.completedThisWeek },
              { label: 'Created', value: data.weekOverview.createdThisWeek },
              { label: 'Due', value: data.weekOverview.dueThisWeek },
              { label: 'Day streak', value: data.weekOverview.activeStreakDays },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg bg-elevated/50 border border-border px-3 py-2.5"
              >
                <p className="text-[11px] text-text-secondary">{metric.label}</p>
                <p className="text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-2 rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Recent Notes</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Your most recently edited notes
              </p>
            </div>
            <Link
              to="/notes"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              All notes <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.recentNotes.length === 0 ? (
            <EmptyState
              compact
              icon={FileText}
              title="No notes yet"
              description="Capture meeting notes, plans, and reference material in one place."
              action={
                <Button size="sm" variant="secondary" onClick={handleQuickCreateNote}>
                  <Plus className="w-3.5 h-3.5" />
                  Create note
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {data.recentNotes.map((note: Note) => (
                <Link
                  key={note.id}
                  to={`/notes?noteId=${note.id}`}
                  className="block p-3 rounded-lg bg-elevated/40 hover:bg-hover border border-border transition-colors"
                >
                  <p className="text-xs font-medium text-text-primary truncate">
                    {note.title}
                  </p>
                  <p className="text-[11px] text-text-muted mt-1 line-clamp-2">
                    {note.plainText.trim() || 'Empty note'}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2 text-[10px] text-text-muted">
                    <span className="truncate">{note.project?.name ?? 'Personal'}</span>
                    <span className="shrink-0">
                      {formatDisplayDate(note.updatedAt.slice(0, 10))}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Today's Tasks */}
        <section className="lg:col-span-2 rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Today&apos;s Tasks
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Tasks due today ({todayStr()})
              </p>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.todayTasks.length === 0 ? (
            <EmptyState
              compact
              icon={CheckCircle2}
              title="Nothing due today"
              description="Schedule a task for today or inspect your upcoming deadlines."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => openQuickTask({ dueDate: todayStr() })}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add task for today
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border">
              {data.todayTasks.map((task) => {
                const prio = TASK_PRIORITY_META[task.priority];
                const done = task.status === 'DONE';
                return (
                  <div
                    key={task.id}
                    className="py-3 flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleTask(task)}
                        aria-label={
                          done ? `Reopen ${task.title}` : `Complete ${task.title}`
                        }
                        className={`w-4.5 h-4.5 w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-accent border-accent text-white'
                            : 'border-border-strong hover:border-accent'
                        }`}
                      >
                        {done && <Check className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingTask(task)}
                        className={`text-left text-sm truncate hover:text-accent transition-colors ${
                          done ? 'line-through text-text-muted' : 'text-text-primary'
                        }`}
                      >
                        {task.title}
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.project && (
                        <Badge className="hidden sm:inline-flex bg-elevated text-text-secondary border-border">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: task.project.color }}
                          />
                          {task.project.name}
                        </Badge>
                      )}
                      {task.dueTime && (
                        <span className="text-xs text-text-muted inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTime12h(task.dueTime)}
                        </span>
                      )}
                      <Badge className={prio.badgeClass}>{prio.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Deadlines */}
        <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Upcoming Deadlines
            </h3>
            <Link
              to="/calendar"
              className="text-xs font-medium text-accent hover:underline"
            >
              Calendar
            </Link>
          </div>

          {data.upcomingDeadlines.length === 0 ? (
            <EmptyState
              compact
              icon={Calendar}
              title="No pending deadlines"
              description="Tasks with due dates will appear here sorted by urgency."
            />
          ) : (
            <div className="space-y-2.5">
              {data.upcomingDeadlines.map((task) => {
                const urgency = getUrgencyBadge(task.dueDate, task.status);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setEditingTask(task)}
                    className="w-full text-left p-3 rounded-lg bg-elevated/50 hover:bg-hover border border-border transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-text-primary line-clamp-1">
                        {task.title}
                      </p>
                      {urgency && (
                        <Badge className={`${urgency.className} shrink-0`}>
                          {urgency.label}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-text-muted">
                      <span>{task.project?.name ?? 'Personal'}</span>
                      {task.dueDate && (
                        <>
                          <span>·</span>
                          <span>{task.dueDate}</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Project Progress & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Project Progress
            </h3>
            <Link
              to="/projects"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              All projects <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.projectProgress.length === 0 ? (
            <EmptyState
              compact
              icon={FolderKanban}
              title="No active projects"
              description="Create a project to organize tasks and track completion."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setQuickProjectOpen(true)}
                >
                  Create Project
                </Button>
              }
            />
          ) : (
            <div className="space-y-3.5">
              {data.projectProgress.map((proj) => (
                <Link
                  key={proj.id}
                  to={`/projects/${proj.id}`}
                  className="block p-3 rounded-lg bg-elevated/40 hover:bg-hover border border-border transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: proj.color }}
                      >
                        <ProjectIcon name={proj.icon} className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-xs font-medium text-text-primary truncate">
                        {proj.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <span className="text-text-muted tabular-nums">
                        {proj.completedTaskCount}/{proj.taskCount} tasks
                      </span>
                      <span className="font-semibold text-text-primary tabular-nums">
                        {proj.progress}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${proj.progress}%`,
                        backgroundColor: proj.color,
                      }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Recent Activity
            </h3>
            <span className="text-[11px] text-text-muted">Live workspace log</span>
          </div>

          {data.recentActivity.length === 0 ? (
            <EmptyState
              compact
              icon={Clock}
              title="No activity recorded yet"
              description="Creating, completing, or updating items will appear here."
            />
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {data.recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-3 py-2 border-b border-border/60 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-text-primary truncate">
                      <span className="font-medium capitalize text-accent">
                        {act.action.toLowerCase()}
                      </span>{' '}
                      <span className="text-text-secondary">
                        {act.entityType.toLowerCase()}
                      </span>{' '}
                      <span className="font-medium">&ldquo;{act.title}&rdquo;</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-text-muted shrink-0">
                    {new Date(act.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <TaskFormModal
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        task={editingTask}
        projects={projects}
      />
    </div>
  );
}
