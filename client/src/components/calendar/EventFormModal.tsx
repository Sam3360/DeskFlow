import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { todayStr } from '@shared/dates';
import type { CalendarEvent, Project } from '@shared/types';
import { api } from '@/lib/api';
import { ACCENT_COLORS } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';

interface EventFormModalProps {
  open: boolean;
  onClose: () => void;
  event?: CalendarEvent | null;
  defaultDate?: string;
  projects: Project[];
}

export function EventFormModal({
  open,
  onClose,
  event,
  defaultDate,
  projects,
}: EventFormModalProps) {
  const { activeWorkspaceId, notify, bumpDataVersion } = useDeskflow();
  const isEditing = Boolean(event);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayStr());
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [projectId, setProjectId] = useState('');
  const [color, setColor] = useState('#8B7CFF');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (event) {
      setTitle(event.title);
      setDescription(event.description);
      setDate(event.date);
      setAllDay(event.allDay);
      setStartTime(event.startTime ?? '09:00');
      setEndTime(event.endTime ?? '10:00');
      setLocation(event.location);
      setProjectId(event.projectId ?? '');
      setColor(event.color);
    } else {
      setTitle('');
      setDescription('');
      setDate(defaultDate ?? todayStr());
      setAllDay(false);
      setStartTime('09:00');
      setEndTime('10:00');
      setLocation('');
      setProjectId('');
      setColor('#8B7CFF');
    }
  }, [open, event, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Event title is required');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        workspaceId: activeWorkspaceId,
        title: title.trim(),
        description: description.trim(),
        date,
        allDay,
        startTime: allDay ? null : startTime || null,
        endTime: allDay ? null : endTime || null,
        location: location.trim(),
        projectId: projectId || null,
        color,
      };

      if (isEditing) {
        await api.updateEvent(event!.id, payload);
        notify('success', 'Event updated');
      } else {
        await api.createEvent(payload);
        notify('success', 'Event created');
      }
      bumpDataVersion();
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    try {
      await api.deleteEvent(event.id);
      notify('success', 'Event deleted');
      setConfirmDelete(false);
      bumpDataVersion();
      onClose();
    } catch {
      notify('error', 'Failed to delete event');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEditing ? 'Edit Event' : 'New Calendar Event'}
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
              htmlFor="event-title"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Title *
            </label>
            <input
              id="event-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Sprint Planning Sync"
              autoFocus
              className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-date"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Date *
              </label>
              <input
                id="event-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="accent-[var(--df-accent)]"
                />
                All-day event
              </label>
            </div>
          </div>

          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="event-start-time"
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                >
                  Start time
                </label>
                <input
                  id="event-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="event-end-time"
                  className="block text-xs font-medium text-text-secondary mb-1.5"
                >
                  End time
                </label>
                <input
                  id="event-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-location"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Location / Link
              </label>
              <input
                id="event-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Zoom or Room B"
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="event-project"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Project
              </label>
              <select
                id="event-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="event-description"
              className="block text-xs font-medium text-text-secondary mb-1.5"
            >
              Description
            </label>
            <textarea
              id="event-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Agenda or notes..."
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Color
            </label>
            <div className="flex gap-2">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={`Event color ${c.name}`}
                  className={`w-6 h-6 rounded-full border-2 ${
                    color === c.hex ? 'border-text-primary scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            {isEditing ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {isEditing ? 'Save Event' : 'Create Event'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title="Delete event"
        message={`Delete "${event?.title}"?`}
        confirmLabel="Delete"
      />
    </>
  );
}
