import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  Edit3,
  Kanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate, isOverdue } from '@shared/dates';
import type { Project, Task, TaskPriority, TaskStatus, TaskViewMode } from '@shared/types';
import { api } from '@/lib/api';
import { TASK_PRIORITY_META, TASK_STATUS_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageSkeleton } from '@/components/ui/Skeleton';

type QuickFilter = 'ALL' | 'TODAY' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED' | 'ARCHIVED';

const QUICK_FILTERS: Array<{ id: QuickFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'TODAY', label: 'Today' },
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'ARCHIVED', label: 'Archived' },
];

export function TasksPage() {
  const { activeWorkspace, activeWorkspaceId, dataVersion, bumpDataVersion, notify } =
    useDeskflow();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const [view, setView] = useState<TaskViewMode>(
    activeWorkspace?.defaultTaskView ?? 'list'
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [tagFilter, setTagFilter] = useState('ALL');
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'createdAt' | 'dueDate' | 'priority'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<TaskStatus>('TODO');
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const effectiveStatus =
        quickFilter === 'COMPLETED'
          ? 'DONE'
          : quickFilter === 'ARCHIVED'
          ? 'ALL'
          : statusFilter;
      const due =
        quickFilter === 'TODAY'
          ? 'today'
          : quickFilter === 'UPCOMING'
          ? 'upcoming'
          : quickFilter === 'OVERDUE'
          ? 'overdue'
          : undefined;

      const [tasksRes, projectsRes] = await Promise.all([
        api.getTasks({
          workspaceId: activeWorkspaceId,
          status: effectiveStatus,
          priority: priorityFilter,
          projectId: projectFilter,
          search,
          // The board shows the user's manual order; list/grid keep the chosen sort.
          sortBy: view === 'kanban' ? 'position' : sortBy,
          sortDir: view === 'kanban' ? 'asc' : sortDir,
          due,
          tag: tagFilter,
          archived: quickFilter === 'ARCHIVED',
        }),
        api.getProjects(activeWorkspaceId),
      ]);
      setTasks(tasksRes.tasks);
      setProjects(projectsRes.projects);
      setKnownTags((prev) =>
        Array.from(new Set([...prev, ...tasksRes.tasks.flatMap((t) => t.tags)])).sort()
      );
      setSelectedIds((prev) =>
        prev.filter((id) => tasksRes.tasks.some((t) => t.id === id))
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [
    activeWorkspaceId,
    statusFilter,
    priorityFilter,
    projectFilter,
    quickFilter,
    tagFilter,
    search,
    sortBy,
    sortDir,
    view,
    notify,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === tasks.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(tasks.map((t) => t.id));
    }
  };

  const handleToggleComplete = async (task: Task) => {
    const nextStatus: TaskStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await api.updateTask(task.id, { status: nextStatus });
      notify('success', nextStatus === 'DONE' ? 'Task completed' : 'Task reopened');
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update task');
    }
  };

  const handleKanbanReorder = async (
    taskId: string,
    nextStatus: TaskStatus,
    orderedIds: string[]
  ) => {
    if (!activeWorkspaceId) return;
    const snapshot = tasks;
    const previousStatus = tasks.find((t) => t.id === taskId)?.status;
    const positions = new Map(orderedIds.map((id, index) => [id, index]));

    // Optimistic update so the card stays where it was dropped.
    setTasks((prev) =>
      prev.map((task) => {
        const position = positions.get(task.id);
        if (task.id === taskId) {
          return {
            ...task,
            status: nextStatus,
            position: position ?? task.position,
            completedAt:
              nextStatus === 'DONE' && task.status !== 'DONE'
                ? new Date().toISOString()
                : nextStatus !== 'DONE' && task.status === 'DONE'
                ? null
                : task.completedAt,
          };
        }
        return position === undefined ? task : { ...task, position };
      })
    );

    try {
      await api.reorderTasks({
        workspaceId: activeWorkspaceId,
        status: nextStatus,
        orderedIds,
      });
      if (previousStatus !== nextStatus) {
        notify('success', `Moved to ${TASK_STATUS_META[nextStatus].label}`);
      }
      bumpDataVersion();
    } catch {
      setTasks(snapshot);
      notify('error', 'Failed to move task');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteTask(deleteTarget.id);
      notify('success', 'Task deleted');
      setDeleteTarget(null);
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to delete task');
    }
  };

  const handleBulkStatus = async (status: TaskStatus) => {
    if (selectedIds.length === 0) return;
    try {
      await api.bulkUpdateTasks({ ids: selectedIds, status });
      notify('success', `Updated ${selectedIds.length} task(s)`);
      setSelectedIds([]);
      bumpDataVersion();
    } catch {
      notify('error', 'Bulk update failed');
    }
  };

  const handleBulkPriority = async (priority: TaskPriority) => {
    if (selectedIds.length === 0) return;
    try {
      await api.bulkUpdateTasks({ ids: selectedIds, priority });
      notify('success', `Updated priority on ${selectedIds.length} task(s)`);
      setSelectedIds([]);
      bumpDataVersion();
    } catch {
      notify('error', 'Bulk update failed');
    }
  };

  const handleBulkDelete = async () => {
    try {
      await api.bulkUpdateTasks({ ids: selectedIds, delete: true });
      notify('success', `Deleted ${selectedIds.length} task(s)`);
      setSelectedIds([]);
      setBulkDeleteConfirm(false);
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to delete selected tasks');
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">My Tasks</h2>
          <p className="text-xs text-text-secondary">
            {tasks.length} task{tasks.length === 1 ? '' : 's'} matching current filters
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-surface border border-border p-0.5">
            {(
              [
                { id: 'list', label: 'List', icon: List },
                { id: 'grid', label: 'Grid', icon: LayoutGrid },
                { id: 'kanban', label: 'Board', icon: Kanban },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  view === id
                    ? 'bg-elevated text-text-primary shadow-df-sm'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingTask(null);
              setDefaultStatus('TODO');
              setModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </Button>
        </div>
      </div>

      {/* Quick Filters */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Task filters">
        {QUICK_FILTERS.map((filter) => {
          const active = quickFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setQuickFilter(filter.id);
                if (filter.id === 'COMPLETED' || filter.id === 'ARCHIVED') {
                  setStatusFilter('ALL');
                }
              }}
              className={`px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                active
                  ? 'bg-accent-soft text-accent border-accent/40'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary hover:bg-hover'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl bg-surface border border-border p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks by title, description, or tag..."
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-elevated border border-border text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="ALL">All statuses</option>
          {Object.entries(TASK_STATUS_META).map(([k, meta]) => (
            <option key={k} value={k}>
              {meta.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="ALL">All priorities</option>
          {Object.entries(TASK_PRIORITY_META).map(([k, meta]) => (
            <option key={k} value={k}>
              {meta.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="ALL">All projects</option>
          <option value="NONE">No project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by label"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="ALL">All labels</option>
          {knownTags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'createdAt' | 'dueDate' | 'priority')
            }
            className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="createdAt">Sort: Created</option>
            <option value="dueDate">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
          </select>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-secondary hover:text-text-primary"
          >
            {sortDir === 'asc' ? 'Asc' : 'Desc'}
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl bg-accent-soft border border-accent/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-text-primary">
            {selectedIds.length} task{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk change status"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  void handleBulkStatus(e.target.value as TaskStatus);
                  e.target.value = '';
                }
              }}
              className="h-7 px-2 rounded-md bg-surface border border-border text-xs text-text-primary"
            >
              <option value="" disabled>
                Set status...
              </option>
              {Object.entries(TASK_STATUS_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Bulk change priority"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  void handleBulkPriority(e.target.value as TaskPriority);
                  e.target.value = '';
                }
              }}
              className="h-7 px-2 rounded-md bg-surface border border-border text-xs text-text-primary"
            >
              <option value="" disabled>
                Set priority...
              </option>
              {Object.entries(TASK_PRIORITY_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>

            <Button
              size="sm"
              variant="danger"
              onClick={() => setBulkDeleteConfirm(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Task Views */}
      {tasks.length === 0 && view !== 'kanban' ? (
        <EmptyState
          icon={CheckSquare}
          title={quickFilter === 'ARCHIVED' ? 'No archived tasks' : 'No tasks found'}
          description={
            quickFilter === 'ARCHIVED'
              ? 'Archived tasks are hidden from your active lists but never deleted. Archive a task from its edit dialog to see it here.'
              : 'Create a new task or adjust your filters to see matching tasks.'
          }
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Create Task
            </Button>
          }
        />
      ) : view === 'kanban' ? (
        <KanbanBoard
          tasks={tasks}
          onReorderTasks={handleKanbanReorder}
          onAddTaskInColumn={(colStatus) => {
            setEditingTask(null);
            setDefaultStatus(colStatus);
            setModalOpen(true);
          }}
          onEditTask={(t) => {
            setEditingTask(t);
            setModalOpen(true);
          }}
          onDeleteTask={(t) => setDeleteTarget(t)}
        />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {tasks.map((task) => {
            const done = task.status === 'DONE';
            const overdue = isOverdue(task.dueDate, task.status);
            const prio = TASK_PRIORITY_META[task.priority];
            const statusMeta = TASK_STATUS_META[task.status];
            const completedSubs = task.subtasks.filter((s) => s.completed).length;

            return (
              <div
                key={task.id}
                className="rounded-xl bg-surface border border-border hover:border-border-strong p-4 flex flex-col justify-between gap-3 shadow-df-sm transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        aria-label={`Select ${task.title}`}
                        checked={selectedIds.includes(task.id)}
                        onChange={() => toggleSelect(task.id)}
                        className="mt-1 accent-[var(--df-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setModalOpen(true);
                        }}
                        className={`text-left text-sm font-medium hover:text-accent transition-colors line-clamp-2 ${
                          done ? 'line-through text-text-muted' : 'text-text-primary'
                        }`}
                      >
                        {task.title}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleComplete(task)}
                      aria-label={done ? 'Reopen task' : 'Complete task'}
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-accent border-accent text-white'
                          : 'border-border-strong hover:border-accent'
                      }`}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </button>
                  </div>

                  {task.description && (
                    <p className="text-xs text-text-secondary mt-2 line-clamp-2">
                      {task.description}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-border/60">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>
                    <Badge className={prio.badgeClass}>{prio.label}</Badge>
                    {task.project && (
                      <Badge className="bg-elevated text-text-secondary border-border">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: task.project.color }}
                        />
                        {task.project.name}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-text-muted">
                    <span className={overdue ? 'text-rose-400 font-medium' : ''}>
                      {task.dueDate ? formatDisplayDate(task.dueDate) : 'No due date'}
                    </span>
                    <div className="flex items-center gap-2">
                      {task.subtasks.length > 0 && (
                        <span>
                          {completedSubs}/{task.subtasks.length} subtasks
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`Delete ${task.title}`}
                        className="hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-surface border border-border overflow-hidden shadow-df-sm">
          <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-elevated/40 text-[11px] font-medium text-text-muted">
            <input
              type="checkbox"
              aria-label="Select all tasks"
              checked={tasks.length > 0 && selectedIds.length === tasks.length}
              onChange={toggleSelectAll}
              className="accent-[var(--df-accent)]"
            />
            <span className="flex-1">Task</span>
            <span className="hidden md:inline w-28">Project</span>
            <span className="hidden sm:inline w-24">Status</span>
            <span className="w-20">Priority</span>
            <span className="hidden sm:inline w-24">Due</span>
            <span className="w-16 text-right">Actions</span>
          </div>

          <div className="divide-y divide-border">
            {tasks.map((task) => {
              const done = task.status === 'DONE';
              const overdue = isOverdue(task.dueDate, task.status);
              const prio = TASK_PRIORITY_META[task.priority];
              const statusMeta = TASK_STATUS_META[task.status];
              const completedSubs = task.subtasks.filter((s) => s.completed).length;

              return (
                <div
                  key={task.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-hover/60 transition-colors"
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${task.title}`}
                    checked={selectedIds.includes(task.id)}
                    onChange={() => toggleSelect(task.id)}
                    className="accent-[var(--df-accent)] shrink-0"
                  />

                  <button
                    type="button"
                    onClick={() => void handleToggleComplete(task)}
                    aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className={`w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-accent border-accent text-white'
                        : 'border-border-strong hover:border-accent'
                    }`}
                  >
                    {done && <Check className="w-3 h-3" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setModalOpen(true);
                      }}
                      className={`text-left text-sm font-medium truncate block max-w-full hover:text-accent transition-colors ${
                        done ? 'line-through text-text-muted' : 'text-text-primary'
                      }`}
                    >
                      {task.title}
                    </button>
                    {(task.subtasks.length > 0 || task.tags.length > 0) && (
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-text-muted">
                        {task.subtasks.length > 0 && (
                          <span>
                            {completedSubs}/{task.subtasks.length} subtasks
                          </span>
                        )}
                        {task.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="text-accent/90">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="hidden md:flex w-28 items-center">
                    {task.project ? (
                      <Badge className="bg-elevated text-text-secondary border-border max-w-full">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: task.project.color }}
                        />
                        <span className="truncate">{task.project.name}</span>
                      </Badge>
                    ) : (
                      <span className="text-xs text-text-muted">—</span>
                    )}
                  </div>

                  <div className="hidden sm:flex w-24">
                    <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>
                  </div>

                  <div className="w-20">
                    <Badge className={prio.badgeClass}>{prio.label}</Badge>
                  </div>

                  <div className="hidden sm:flex w-24 items-center gap-1 text-xs">
                    {task.dueDate ? (
                      <span
                        className={`inline-flex items-center gap-1 ${
                          overdue ? 'text-rose-400 font-medium' : 'text-text-secondary'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {formatDisplayDate(task.dueDate)}
                      </span>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </div>

                  <div className="w-16 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${task.title}`}
                      className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-elevated"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(task)}
                      aria-label={`Delete ${task.title}`}
                      className="p-1.5 rounded-md text-text-secondary hover:text-rose-400 hover:bg-elevated"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TaskFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        task={editingTask}
        projects={projects}
        defaultStatus={defaultStatus}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete task"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={bulkDeleteConfirm}
        onClose={() => setBulkDeleteConfirm(false)}
        onConfirm={handleBulkDelete}
        title="Delete selected tasks"
        message={`Delete ${selectedIds.length} selected task(s)? This cannot be undone.`}
        confirmLabel="Delete All"
      />
    </div>
  );
}
