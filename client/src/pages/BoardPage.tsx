import { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { Project, Task, TaskStatus } from '@shared/types';
import { api } from '@/lib/api';
import { TASK_PRIORITY_META, TASK_STATUS_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PageSkeleton } from '@/components/ui/Skeleton';

export function BoardPage() {
  const { activeWorkspaceId, dataVersion, bumpDataVersion, notify } = useDeskflow();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<TaskStatus>('TODO');
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const [tasksRes, projectsRes] = await Promise.all([
        api.getTasks({
          workspaceId: activeWorkspaceId,
          projectId: projectFilter,
          priority: priorityFilter,
          search,
          sortBy: 'position',
          sortDir: 'asc',
        }),
        api.getProjects(activeWorkspaceId),
      ]);
      setTasks(tasksRes.tasks.filter((t) => t.status !== 'CANCELLED'));
      setProjects(projectsRes.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load board');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, projectFilter, priorityFilter, search, notify]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleReorderTasks = async (
    taskId: string,
    nextStatus: TaskStatus,
    orderedIds: string[]
  ) => {
    if (!activeWorkspaceId) return;
    const snapshot = tasks;
    const previousStatus = tasks.find((t) => t.id === taskId)?.status;
    const positions = new Map(orderedIds.map((id, index) => [id, index]));

    // Optimistic UI update so the card stays where it was dropped.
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
      notify('error', 'Failed to update task column');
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

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Kanban Board</h2>
          <p className="text-xs text-text-secondary">
            Drag cards across columns or use the card menu for keyboard movement.
          </p>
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
          New Task
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-surface border border-border p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter board cards..."
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-elevated border border-border text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter board by project"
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
          aria-label="Filter board by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="ALL">All priorities</option>
          {Object.entries(TASK_PRIORITY_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <KanbanBoard
        tasks={tasks}
        onReorderTasks={handleReorderTasks}
        onAddTaskInColumn={(status) => {
          setEditingTask(null);
          setDefaultStatus(status);
          setModalOpen(true);
        }}
        onEditTask={(task) => {
          setEditingTask(task);
          setModalOpen(true);
        }}
        onDeleteTask={(task) => setDeleteTarget(task)}
      />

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
        message={`Delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
