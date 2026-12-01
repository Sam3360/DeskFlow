import React, { useEffect, useState } from 'react';
import type { Project, ProjectStatus } from '@shared/types';
import { api } from '@/lib/api';
import {
  ACCENT_COLORS,
  PROJECT_ICONS,
  PROJECT_STATUS_META,
} from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ProjectIcon } from '@/components/ui/ProjectIcon';

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  onSaved?: (project: Project) => void;
}

export function ProjectFormModal({
  open,
  onClose,
  project,
  onSaved,
}: ProjectFormModalProps) {
  const { activeWorkspaceId, notify, bumpDataVersion } = useDeskflow();
  const isEditing = Boolean(project);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#8B7CFF');
  const [icon, setIcon] = useState('folder');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (project) {
      setName(project.name);
      setDescription(project.description);
      setColor(project.color);
      setIcon(project.icon);
      setStatus(project.status);
      setStartDate(project.startDate ?? '');
      setTargetDate(project.targetDate ?? '');
    } else {
      setName('');
      setDescription('');
      setColor('#8B7CFF');
      setIcon('folder');
      setStatus('ACTIVE');
      setStartDate('');
      setTargetDate('');
    }
  }, [open, project]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Project name is required');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        workspaceId: activeWorkspaceId,
        name: name.trim(),
        description: description.trim(),
        color,
        icon,
        status,
        startDate: startDate || null,
        targetDate: targetDate || null,
      };

      const { project: saved } = isEditing
        ? await api.updateProject(project!.id, payload)
        : await api.createProject(payload);

      notify('success', isEditing ? 'Project updated' : 'Project created');
      bumpDataVersion();
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save project');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Project' : 'New Project'}
      size="md"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        {formError && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
            {formError}
          </div>
        )}

        <div>
          <label
            htmlFor="project-name"
            className="block text-xs font-medium text-text-secondary mb-1.5"
          >
            Project name *
          </label>
          <input
            id="project-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Mobile App Redesign"
            autoFocus
            className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="project-description"
            className="block text-xs font-medium text-text-secondary mb-1.5"
          >
            Description
          </label>
          <textarea
            id="project-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Goals, scope, or key milestones..."
            className="w-full px-3 py-2 rounded-lg bg-elevated border border-border text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={`Color ${c.name}`}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    color === c.hex
                      ? 'border-text-primary scale-110'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Icon
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PROJECT_ICONS.map((iconName) => (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => setIcon(iconName)}
                  aria-label={`Icon ${iconName}`}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                    icon === iconName
                      ? 'bg-accent-soft border-accent text-accent'
                      : 'bg-elevated border-border text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <ProjectIcon name={iconName} className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="project-status"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
            >
              {Object.entries(PROJECT_STATUS_META).map(([k, meta]) => (
                <option key={k} value={k}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="project-start-date"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Start date
            </label>
            <input
              id="project-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="project-target-date"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Target deadline
            </label>
            <input
              id="project-target-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {isEditing ? 'Save Project' : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
