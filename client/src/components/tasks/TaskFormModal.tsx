import React, { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Check, Copy, Plus, Trash2, X } from 'lucide-react';
import type {
  Project,
  RecurrenceRule,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
} from '@shared/types';
import { api } from '@/lib/api';
import { TASK_PRIORITY_META, TASK_STATUS_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  projects: Project[];
  defaultStatus?: TaskStatus;
  defaultProjectId?: string | null;
  defaultDueDate?: string | null;
  onSaved?: (task: Task) => void;
  onDeleted?: (taskId: string) => void;
}

export function TaskFormModal({
  open,
  onClose,
  task,
  projects,
  defaultStatus = 'TODO',
  defaultProjectId = null,
  defaultDueDate = null,
  onSaved,
  onDeleted,
}: TaskFormModalProps) {
  const { activeWorkspaceId, profile, notify, bumpDataVersion } = useDeskflow();
  const isEditing = Boolean(task);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [projectId, setProjectId] = useState<string>('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('NONE');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [draftSubtasks, setDraftSubtasks] = useState<
    Array<{ title: string; completed: boolean }>
  >([]);
  const [subtaskInput, setSubtaskInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setTagInput('');
    setSubtaskInput('');
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setStatus(task.status);
      setPriority(task.priority);
      setProjectId(task.projectId ?? '');
      setDueDate(task.dueDate ?? '');
      setDueTime(task.dueTime ?? '');
      setRecurrence(task.recurrence);
      setTags(task.tags);
      setSubtasks(task.subtasks);
      setDraftSubtasks([]);
    } else {
      setTitle('');
      setDescription('');
      setStatus(defaultStatus);
      setPriority(profile?.defaultTaskPriority ?? 'MEDIUM');
      setProjectId(defaultProjectId ?? '');
      setDueDate(defaultDueDate ?? '');
      setDueTime('');
      setRecurrence('NONE');
      setTags([]);
      setSubtasks([]);
      setDraftSubtasks([]);
    }
  }, [open, task, defaultStatus, defaultProjectId, defaultDueDate, profile?.defaultTaskPriority]);

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || tags.includes(clean)) {
      setTagInput('');
      return;
    }
    if (tags.length >= 15) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleAddSubtask = async () => {
    const clean = subtaskInput.trim();
    if (!clean) return;
    setSubtaskInput('');

    if (task) {
      try {
        const { subtask } = await api.addSubtask(task.id, clean);
        setSubtasks((prev) => [...prev, subtask]);
        bumpDataVersion();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to add subtask');
      }
    } else {
      setDraftSubtasks((prev) => [...prev, { title: clean, completed: false }]);
    }
  };

  const handleToggleExistingSubtask = async (sub: Subtask) => {
    if (!task) return;
    try {
      const { subtask } = await api.updateSubtask(task.id, sub.id, {
        completed: !sub.completed,
      });
      setSubtasks((prev) => prev.map((s) => (s.id === sub.id ? subtask : s)));
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update subtask');
    }
  };

  const handleRemoveExistingSubtask = async (subId: string) => {
    if (!task) return;
    try {
      await api.deleteSubtask(task.id, subId);
      setSubtasks((prev) => prev.filter((s) => s.id !== subId));
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to remove subtask');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Task title is required');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        workspaceId: activeWorkspaceId,
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        projectId: projectId || null,
        dueDate: dueDate || null,
        dueTime: dueDate && dueTime ? dueTime : null,
        recurrence: dueDate ? recurrence : 'NONE',
        tags,
        ...(!isEditing && draftSubtasks.length > 0
          ? { subtasks: draftSubtasks }
          : {}),
      };

      const { task: saved } = isEditing
        ? await api.updateTask(task!.id, payload)
        : await api.createTask(payload);

      notify('success', isEditing ? 'Task updated' : 'Task created');
      bumpDataVersion();
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!task) return;
    setActionBusy(true);
    try {
      await api.duplicateTask(task.id);
      notify('success', 'Task duplicated');
      bumpDataVersion();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to duplicate task');
    } finally {
      setActionBusy(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!task) return;
    setActionBusy(true);
    try {
      await api.updateTask(task.id, { archived: !task.archived });
      notify('success', task.archived ? 'Task restored' : 'Task archived');
      bumpDataVersion();
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to archive task');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    setDeleting(true);
    try {
      await api.deleteTask(task.id);
      notify('success', 'Task deleted');
      bumpDataVersion();
      onDeleted?.(task.id);
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEditing ? 'Edit Task' : 'New Task'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Title *
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Review architecture proposal"
              autoFocus
              className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="task-description"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Description
            </label>
            <textarea
              id="task-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Add context, acceptance criteria, or notes..."
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-border text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="task-status"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Status
              </label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                {Object.entries(TASK_STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                {Object.entries(TASK_PRIORITY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-project"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Project
              </label>
              <select
                id="task-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                <option value="">No project</option>
                {projects
                  .filter((p) => p.status !== 'ARCHIVED' || p.id === projectId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-due-date"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Due date
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="task-due-time"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Due time (optional)
              </label>
              <input
                id="task-due-time"
                type="time"
                value={dueTime}
                disabled={!dueDate}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-40"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="task-recurrence"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Repeat
            </label>
            <select
              id="task-recurrence"
              value={recurrence}
              disabled={!dueDate}
              onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
              className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none disabled:opacity-40"
            >
              <option value="NONE">Does not repeat</option>
              <option value="DAILY">Every day</option>
              <option value="WEEKLY">Every week</option>
              <option value="MONTHLY">Every month</option>
            </select>
            <p className="text-[11px] text-text-muted mt-1">
              Needs a due date. Completing the task schedules the next occurrence
              automatically without duplicating existing ones.
            </p>
          </div>

          {/* Tags */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Tags
            </label>
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent-soft text-accent text-xs font-medium"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    aria-label={`Remove tag ${tag}`}
                    className="hover:text-text-primary"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="Add a tag and press Enter"
                className="flex-1 h-8 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
              <Button type="button" size="sm" variant="secondary" onClick={addTag}>
                Add
              </Button>
            </div>
          </div>

          {/* Subtasks */}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Subtasks
            </label>
            <div className="space-y-1.5 mb-2">
              {isEditing
                ? subtasks.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-elevated/60 border border-border"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleExistingSubtask(sub)}
                        className="flex items-center gap-2 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            sub.completed
                              ? 'bg-accent border-accent text-white'
                              : 'border-border-strong'
                          }`}
                        >
                          {sub.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            sub.completed
                              ? 'line-through text-text-muted'
                              : 'text-text-primary'
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveExistingSubtask(sub.id)}
                        aria-label="Delete subtask"
                        className="text-text-muted hover:text-rose-400 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                : draftSubtasks.map((sub, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-elevated/60 border border-border"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSubtasks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, completed: !item.completed } : item
                            )
                          )
                        }
                        className="flex items-center gap-2 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            sub.completed
                              ? 'bg-accent border-accent text-white'
                              : 'border-border-strong'
                          }`}
                        >
                          {sub.completed && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-xs truncate ${
                            sub.completed
                              ? 'line-through text-text-muted'
                              : 'text-text-primary'
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove draft subtask"
                        className="text-text-muted hover:text-rose-400 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={subtaskInput}
                onChange={(e) => setSubtaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddSubtask();
                  }
                }}
                placeholder="Add a subtask step..."
                className="flex-1 h-8 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleAddSubtask}
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </Button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-border">
            {isEditing ? (
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={actionBusy}
                  onClick={() => void handleDuplicate()}
                  title="Duplicate task"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Duplicate</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={actionBusy}
                  onClick={() => void handleArchiveToggle()}
                  title={task?.archived ? 'Restore task' : 'Archive task'}
                >
                  {task?.archived ? (
                    <ArchiveRestore className="w-3.5 h-3.5" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {task?.archived ? 'Restore' : 'Archive'}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(true)}
                  className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </Button>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {isEditing ? 'Save Changes' : 'Create Task'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete task"
        message={`Are you sure you want to delete "${task?.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
      />
    </>
  );
}
