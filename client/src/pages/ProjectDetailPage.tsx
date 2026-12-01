import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Edit3,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate } from '@shared/dates';
import type { Note, Project, Task, TaskStatus } from '@shared/types';
import { api } from '@/lib/api';
import {
  PROJECT_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProjectIcon } from '@/components/ui/ProjectIcon';
import { PageSkeleton } from '@/components/ui/Skeleton';

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeWorkspaceId, dataVersion, bumpDataVersion, notify } = useDeskflow();

  const [project, setProject] = useState<Project | null>(null);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deleteProjectConfirm, setDeleteProjectConfirm] = useState(false);

  const load = useCallback(async () => {
    if (!id || !activeWorkspaceId) return;
    try {
      const [detail, listRes] = await Promise.all([
        api.getProject(id),
        api.getProjects(activeWorkspaceId),
      ]);
      setProject(detail.project);
      setTasks(detail.tasks);
      setNotes(detail.notes);
      setAllProjects(listRes.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Project not found');
      navigate('/projects');
    } finally {
      setLoading(false);
    }
  }, [id, activeWorkspaceId, notify, navigate]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleToggleTask = async (task: Task) => {
    const nextStatus: TaskStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await api.updateTask(task.id, { status: nextStatus });
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update task');
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    try {
      await api.deleteProject(project.id);
      notify('success', 'Project deleted');
      bumpDataVersion();
      navigate('/projects');
    } catch {
      notify('error', 'Failed to delete project');
    }
  };

  if (loading || !project) return <PageSkeleton />;

  const filteredTasks =
    statusFilter === 'ALL'
      ? tasks
      : tasks.filter((t) => t.status === statusFilter);

  const statusMeta = PROJECT_STATUS_META[project.status];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-text-secondary">
        <Link to="/projects" className="inline-flex items-center gap-1 hover:text-text-primary">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Projects
        </Link>
      </div>

      {/* Project Header Card */}
      <div className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: project.color }}
            >
              <ProjectIcon name={project.icon} className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold text-text-primary">
                  {project.name}
                </h2>
                <Badge className={statusMeta.badgeClass}>{statusMeta.label}</Badge>
              </div>
              {project.description && (
                <p className="text-sm text-text-secondary mt-1 max-w-2xl">
                  {project.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-text-muted">
                {project.startDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Started {formatDisplayDate(project.startDate)}
                  </span>
                )}
                {project.targetDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Target {formatDisplayDate(project.targetDate)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditProjectOpen(true)}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteProjectConfirm(true)}
              className="text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Auto-calculated progress bar */}
        <div className="mt-5 pt-4 border-t border-border">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-text-secondary font-medium">
              Completion Progress ({project.completedTaskCount} / {project.taskCount} tasks)
            </span>
            <span className="font-semibold text-text-primary tabular-nums">
              {project.progress}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-elevated overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${project.progress}%`, backgroundColor: project.color }}
            />
          </div>
        </div>
      </div>

      {/* Tasks & Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-text-primary">Project Tasks</h3>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter project tasks"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary"
              >
                <option value="ALL">All</option>
                {Object.entries(TASK_STATUS_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setEditingTask(null);
                  setTaskModalOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Task
              </Button>
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              compact
              icon={Plus}
              title="No tasks in this view"
              description="Add a task linked directly to this project."
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredTasks.map((task) => {
                const done = task.status === 'DONE';
                return (
                  <div
                    key={task.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleTask(task)}
                        className={`w-[18px] h-[18px] rounded border flex items-center justify-center shrink-0 ${
                          done
                            ? 'bg-accent border-accent text-white'
                            : 'border-border-strong hover:border-accent'
                        }`}
                      >
                        {done && <Check className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setTaskModalOpen(true);
                        }}
                        className={`text-left text-sm truncate hover:text-accent ${
                          done ? 'line-through text-text-muted' : 'text-text-primary'
                        }`}
                      >
                        {task.title}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge className={TASK_STATUS_META[task.status].badgeClass}>
                        {TASK_STATUS_META[task.status].label}
                      </Badge>
                      <Badge className={TASK_PRIORITY_META[task.priority].badgeClass}>
                        {TASK_PRIORITY_META[task.priority].label}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">Linked Notes</h3>
            <Link to="/notes" className="text-xs text-accent hover:underline">
              Open Notes
            </Link>
          </div>
          {notes.length === 0 ? (
            <EmptyState
              compact
              icon={FileText}
              title="No linked notes"
              description="Associate notes with this project from the Notes workspace."
            />
          ) : (
            <div className="space-y-2.5">
              {notes.map((note) => (
                <Link
                  key={note.id}
                  to={`/notes?noteId=${note.id}`}
                  className="block p-3 rounded-lg bg-elevated/50 hover:bg-hover border border-border transition-colors"
                >
                  <p className="text-xs font-medium text-text-primary truncate">
                    {note.title}
                  </p>
                  <p className="text-[11px] text-text-muted mt-1 line-clamp-2">
                    {note.plainText || 'Empty note'}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <ProjectFormModal
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        project={project}
      />

      <TaskFormModal
        open={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        task={editingTask}
        projects={allProjects}
        defaultProjectId={project.id}
      />

      <ConfirmDialog
        open={deleteProjectConfirm}
        onClose={() => setDeleteProjectConfirm(false)}
        onConfirm={handleDeleteProject}
        title="Delete project"
        message={`Delete "${project.name}"? Tasks will be unlinked rather than deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
