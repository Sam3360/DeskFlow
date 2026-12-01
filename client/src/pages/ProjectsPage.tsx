import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Calendar,
  Edit3,
  FolderKanban,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate } from '@shared/dates';
import type { Project } from '@shared/types';
import { api } from '@/lib/api';
import { PROJECT_STATUS_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProjectIcon } from '@/components/ui/ProjectIcon';
import { PageSkeleton } from '@/components/ui/Skeleton';

export function ProjectsPage() {
  const { activeWorkspaceId, dataVersion, bumpDataVersion, notify } = useDeskflow();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await api.getProjects(activeWorkspaceId, statusFilter);
      setProjects(res.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, statusFilter, notify]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleToggleArchive = async (proj: Project) => {
    const nextStatus = proj.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    try {
      await api.updateProject(proj.id, { status: nextStatus });
      notify(
        'success',
        nextStatus === 'ARCHIVED' ? 'Project archived' : 'Project restored'
      );
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update project status');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteProject(deleteTarget.id);
      notify('success', 'Project deleted');
      setDeleteTarget(null);
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to delete project');
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">Projects</h2>
          <p className="text-xs text-text-secondary">
            Organize related tasks, deadlines, and notes with live progress tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter projects by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-surface border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="ALL">All statuses</option>
            {Object.entries(PROJECT_STATUS_META).map(([k, meta]) => (
              <option key={k} value={k}>
                {meta.label}
              </option>
            ))}
          </select>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </Button>
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Group tasks under dedicated projects to track completion rates and deadlines."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingProject(null);
                setModalOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Create Project
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((proj) => {
            const statusMeta = PROJECT_STATUS_META[proj.status];
            return (
              <div
                key={proj.id}
                className="rounded-xl bg-surface border border-border hover:border-border-strong p-5 flex flex-col justify-between gap-4 shadow-df-sm transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to={`/projects/${proj.id}`}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: proj.color }}
                      >
                        <ProjectIcon name={proj.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors truncate">
                          {proj.name}
                        </h3>
                        <Badge className={`${statusMeta.badgeClass} mt-1`}>
                          {statusMeta.label}
                        </Badge>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProject(proj);
                          setModalOpen(true);
                        }}
                        aria-label={`Edit ${proj.name}`}
                        className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleArchive(proj)}
                        title={proj.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
                        aria-label={
                          proj.status === 'ARCHIVED'
                            ? `Restore ${proj.name}`
                            : `Archive ${proj.name}`
                        }
                        className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(proj)}
                        aria-label={`Delete ${proj.name}`}
                        className="p-1.5 rounded-md text-text-secondary hover:text-rose-400 hover:bg-hover"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {proj.description && (
                    <p className="text-xs text-text-secondary mt-3 line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-border/60">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-text-secondary">
                        {proj.completedTaskCount} of {proj.taskCount} tasks complete
                      </span>
                      <span className="font-semibold text-text-primary tabular-nums">
                        {proj.progress}%
                      </span>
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
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {proj.targetDate
                        ? `Due ${formatDisplayDate(proj.targetDate)}`
                        : 'No deadline'}
                    </span>
                    <Link
                      to={`/projects/${proj.id}`}
                      className="text-accent font-medium hover:underline"
                    >
                      Open project
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProjectFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProject(null);
        }}
        project={editingProject}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete project"
        message={`Delete "${deleteTarget?.name}"? Associated tasks will remain in your workspace without a project.`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}
