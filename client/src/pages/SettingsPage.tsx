import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Database,
  Download,
  FileSpreadsheet,
  Monitor,
  Moon,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Layers,
} from 'lucide-react';
import { backupPayloadSchema } from '@shared/schemas';
import { DATE_FORMAT_OPTIONS, todayStr } from '@shared/dates';
import type {
  BackupPayload,
  CsvEntity,
  ImportCounts,
  ImportMode,
  ImportPreview,
  TaskPriority,
  TaskViewMode,
  ThemePreference,
} from '@shared/types';
import { api } from '@/lib/api';
import { ACCENT_COLORS, TASK_PRIORITY_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';

type SettingsTab = 'appearance' | 'workspace' | 'notifications' | 'account' | 'data';

const CSV_ENTITY_LABELS: Record<CsvEntity, string> = {
  tasks: 'Tasks',
  projects: 'Projects',
  notes: 'Notes',
  events: 'Calendar',
};

function importSummary(counts: ImportCounts) {
  return `${counts.projects} project(s), ${counts.noteFolders} folder(s), ${counts.tasks} task(s), ${counts.notes} note(s), ${counts.events} event(s)`;
}

function skippedTotal(counts: ImportCounts) {
  return (
    counts.projects +
    counts.noteFolders +
    counts.tasks +
    counts.notes +
    counts.events
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function SettingToggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 py-3 border-b border-border last:border-0 ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <div>
        <h4 className="text-xs font-semibold text-text-primary">{label}</h4>
        <p className="text-[11px] text-text-secondary mt-0.5">{description}</p>
      </div>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 mt-0.5 accent-[var(--df-accent)] cursor-pointer disabled:cursor-not-allowed"
      />
    </div>
  );
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    profile,
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    hasSampleData,
    updateProfile,
    switchWorkspace,
    refreshBootstrap,
    bumpDataVersion,
    notify,
  } = useDeskflow();

  const initialTab = (searchParams.get('tab') as SettingsTab) || 'appearance';
  const [tab, setTab] = useState<SettingsTab>(
    ['appearance', 'workspace', 'notifications', 'account', 'data'].includes(initialTab)
      ? initialTab
      : 'appearance'
  );

  // Account form state
  const [name, setName] = useState(profile?.name ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [role, setRole] = useState(profile?.role ?? '');
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor ?? '#8B7CFF');

  // Workspace form state
  const [wsName, setWsName] = useState(activeWorkspace?.name ?? '');
  const [wsDesc, setWsDesc] = useState(activeWorkspace?.description ?? '');
  const [wsDefaultView, setWsDefaultView] = useState<TaskViewMode>(
    activeWorkspace?.defaultTaskView ?? 'list'
  );
  const [wsWeekStartsOn, setWsWeekStartsOn] = useState<number>(
    activeWorkspace?.weekStartsOn ?? 1
  );
  const [newWsName, setNewWsName] = useState('');
  const [deleteWsConfirm, setDeleteWsConfirm] = useState(false);

  // Data management state
  const [clearSampleConfirm, setClearSampleConfirm] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [importError, setImportError] = useState('');
  const [csvBusy, setCsvBusy] = useState<CsvEntity | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setEmail(profile.email);
      setRole(profile.role);
      setAvatarColor(profile.avatarColor);
    }
  }, [profile]);

  useEffect(() => {
    if (activeWorkspace) {
      setWsName(activeWorkspace.name);
      setWsDesc(activeWorkspace.description);
      setWsDefaultView(activeWorkspace.defaultTaskView);
      setWsWeekStartsOn(activeWorkspace.weekStartsOn);
    }
  }, [activeWorkspace]);

  // A preview is always computed server-side from the same plan the import
  // applies, so the summary and the result cannot disagree.
  useEffect(() => {
    if (!pendingImport) {
      setImportPreview(null);
      return;
    }
    let cancelled = false;
    setImportPreview(null);
    api
      .previewImport(activeWorkspaceId, pendingImport, importMode)
      .then((preview) => {
        if (!cancelled) setImportPreview(preview);
      })
      .catch((err) => {
        if (!cancelled) {
          notify(
            'error',
            err instanceof Error ? err.message : 'Could not preview this backup'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pendingImport, importMode, activeWorkspaceId, notify]);

  const selectTab = (next: SettingsTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile({ name, email, role, avatarColor });
      notify('success', 'Profile updated');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    setBusy(true);
    try {
      await api.updateWorkspace(activeWorkspace.id, {
        name: wsName.trim(),
        description: wsDesc.trim(),
        defaultTaskView: wsDefaultView,
        weekStartsOn: wsWeekStartsOn,
      });
      await refreshBootstrap();
      notify('success', 'Workspace preferences saved');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to update workspace'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setBusy(true);
    try {
      const { workspace } = await api.createWorkspace({ name: newWsName.trim() });
      setNewWsName('');
      await switchWorkspace(workspace.id);
      notify('success', `Created workspace "${workspace.name}"`);
    } catch {
      notify('error', 'Failed to create workspace');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeWorkspace) return;
    try {
      const res = await api.deleteWorkspace(activeWorkspace.id);
      setDeleteWsConfirm(false);
      if (res.fallbackWorkspaceId) {
        await switchWorkspace(res.fallbackWorkspaceId);
      } else {
        await refreshBootstrap();
      }
      notify('success', 'Workspace deleted');
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to delete workspace'
      );
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const payload = await api.exportData(activeWorkspaceId);
      downloadBlob(
        new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
        `deskflow-backup-${todayStr()}.json`
      );
      notify('success', 'JSON backup exported');
    } catch {
      notify('error', 'Failed to export workspace data');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async (entity: CsvEntity) => {
    setCsvBusy(entity);
    try {
      const csv = await api.exportCsv(activeWorkspaceId, entity);
      downloadBlob(
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
        `deskflow-${entity}-${todayStr()}.csv`
      );
      notify('success', `${CSV_ENTITY_LABELS[entity]} CSV exported`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to export CSV');
    } finally {
      setCsvBusy(null);
    }
  };

  const readFileText = (file: File): Promise<string> => {
    if (typeof file.text === 'function') {
      return file.text();
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
      reader.readAsText(file);
    });
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    try {
      const text = await readFileText(file);
      const raw = JSON.parse(text);
      const parsed = backupPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        setImportError(
          `Invalid backup format: ${parsed.error.errors[0]?.message ?? 'Schema mismatch'}`
        );
        return;
      }
      setPendingImport(parsed.data as BackupPayload);
      setImportMode('merge');
      setReplaceConfirmed(false);
      setImportPreview(null);
    } catch {
      setImportError('Could not parse JSON file. Ensure it is a valid Deskflow backup.');
    } finally {
      inputEl.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      const res = await api.importData(activeWorkspaceId, pendingImport, importMode);
      const skipped = skippedTotal(res.skipped);
      setPendingImport(null);
      setImportPreview(null);
      setReplaceConfirmed(false);
      await refreshBootstrap();
      bumpDataVersion();
      notify(
        'success',
        importMode === 'merge'
          ? `Merged ${importSummary(res.counts)}${skipped ? `; skipped ${skipped} existing item(s)` : ''}`
          : `Restored ${importSummary(res.counts)}`
      );
      if (res.unlinkedReferences > 0) {
        notify(
          'info',
          `${res.unlinkedReferences} item(s) referenced missing projects or folders and were imported without that link`
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = async () => {
    setBusy(true);
    try {
      const res = await api.loadSampleData(activeWorkspaceId);
      await refreshBootstrap();
      bumpDataVersion();
      notify(
        'info',
        res.inserted
          ? 'Sample workspace data added'
          : 'Sample data is already present in this workspace'
      );
    } catch {
      notify('error', 'Failed to load sample data');
    } finally {
      setBusy(false);
    }
  };

  const handleClearSample = async () => {
    setBusy(true);
    try {
      await api.clearSampleData(activeWorkspaceId);
      setClearSampleConfirm(false);
      await refreshBootstrap();
      bumpDataVersion();
      notify('success', 'Sample data removed');
    } catch {
      notify('error', 'Failed to remove sample data');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'workspace', label: 'Workspace', icon: Layers },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'account', label: 'Account', icon: User },
    { id: 'data', label: 'Data & Backup', icon: Database },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Settings</h2>
        <p className="text-xs text-text-secondary">
          Customize appearance, manage workspaces, update profile details, and export or
          restore backups.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => selectTab(id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              tab === id
                ? 'bg-accent-soft text-accent'
                : 'text-text-secondary hover:text-text-primary hover:bg-hover'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Appearance */}
      {tab === 'appearance' && (
        <div className="rounded-xl bg-surface border border-border p-5 space-y-6 shadow-df-sm">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Theme Mode</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Choose dark, light, or follow your operating system setting.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              {(
                [
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    void updateProfile({ theme: id as ThemePreference })
                  }
                  className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-xs font-medium transition-colors ${
                    profile?.theme === id
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border bg-elevated/50 text-text-primary hover:bg-hover'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-text-primary">Accent Color</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Applies across highlights, active navigation, and primary actions.
            </p>
            <div className="flex flex-wrap gap-3 mt-3">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => void updateProfile({ accentColor: c.hex })}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                    profile?.accentColor === c.hex
                      ? 'border-accent bg-accent-soft text-text-primary font-medium'
                      : 'border-border bg-elevated/50 text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Date format
              </label>
              <select
                value={profile?.dateFormat ?? 'MMM_D'}
                onChange={(e) =>
                  void updateProfile({
                    dateFormat: e.target.value as NonNullable<
                      typeof profile
                    >['dateFormat'],
                  })
                }
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                {DATE_FORMAT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-text-muted mt-1">
                Used for due dates and deadlines throughout the app.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Default task priority
              </label>
              <select
                value={profile?.defaultTaskPriority ?? 'MEDIUM'}
                onChange={(e) =>
                  void updateProfile({
                    defaultTaskPriority: e.target.value as TaskPriority,
                  })
                }
                className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
              >
                {Object.entries(TASK_PRIORITY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-text-muted mt-1">
                Pre-selected when you create a new task.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-border">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Compact Sidebar
              </h3>
              <p className="text-xs text-text-secondary">
                Collapse the navigation sidebar to icon-only mode on desktop.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Compact sidebar"
              checked={profile?.sidebarCollapsed ?? false}
              onChange={(e) =>
                void updateProfile({ sidebarCollapsed: e.target.checked })
              }
              className="w-4 h-4 accent-[var(--df-accent)] cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Workspace */}
      {tab === 'workspace' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveWorkspace}
            className="rounded-xl bg-surface border border-border p-5 space-y-4 shadow-df-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-primary">
                Current Workspace Preferences
              </h3>
              {workspaces.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleteWsConfirm(true)}
                  className="text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Workspace
                </Button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Workspace name
              </label>
              <input
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Default task view
                </label>
                <select
                  value={wsDefaultView}
                  onChange={(e) => setWsDefaultView(e.target.value as TaskViewMode)}
                  className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary"
                >
                  <option value="list">List view</option>
                  <option value="grid">Grid view</option>
                  <option value="kanban">Kanban view</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Calendar week starts on
                </label>
                <select
                  value={wsWeekStartsOn}
                  onChange={(e) => setWsWeekStartsOn(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-lg bg-elevated border border-border text-xs text-text-primary"
                >
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={busy}>
                Save Workspace
              </Button>
            </div>
          </form>

          <form
            onSubmit={handleCreateWorkspace}
            className="rounded-xl bg-surface border border-border p-5 space-y-3 shadow-df-sm"
          >
            <h3 className="text-sm font-semibold text-text-primary">
              Create Another Workspace
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="e.g., Client Studio or Studies"
                className="flex-1 h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
              <Button type="submit" variant="secondary" size="sm" loading={busy}>
                <Plus className="w-3.5 h-3.5" />
                Create
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Notifications */}
      {tab === 'notifications' && (
        <div className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">
              In-App Reminders
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Deskflow shows deadline reminders inside the app only. No browser
              notifications are sent without your permission.
            </p>
          </div>

          <div className="mt-3">
            <SettingToggle
              label="Enable notifications"
              description="Generate reminders for upcoming and overdue task deadlines."
              checked={profile?.notificationsEnabled ?? true}
              onChange={(next) => {
                setNotificationBusy(true);
                void updateProfile({ notificationsEnabled: next })
                  .catch(() => notify('error', 'Could not update notification settings'))
                  .finally(() => setNotificationBusy(false));
              }}
            />
            <SettingToggle
              label="Deadlines due soon"
              description="Notify when a task is due within the next two days."
              checked={profile?.notifyDueSoon ?? true}
              disabled={!(profile?.notificationsEnabled ?? true) || notificationBusy}
              onChange={(next) => {
                setNotificationBusy(true);
                void updateProfile({ notifyDueSoon: next })
                  .catch(() => notify('error', 'Could not update notification settings'))
                  .finally(() => setNotificationBusy(false));
              }}
            />
            <SettingToggle
              label="Overdue tasks"
              description="Notify when an open task has passed its due date."
              checked={profile?.notifyOverdue ?? true}
              disabled={!(profile?.notificationsEnabled ?? true) || notificationBusy}
              onChange={(next) => {
                setNotificationBusy(true);
                void updateProfile({ notifyOverdue: next })
                  .catch(() => notify('error', 'Could not update notification settings'))
                  .finally(() => setNotificationBusy(false));
              }}
            />
          </div>
        </div>
      )}

      {/* Account */}
      {tab === 'account' && (
        <form
          onSubmit={handleSaveAccount}
          className="rounded-xl bg-surface border border-border p-5 space-y-4 shadow-df-sm"
        >
          <h3 className="text-sm font-semibold text-text-primary">
            Profile Information
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Full name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Optional"
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
              <p className="text-[11px] text-text-muted mt-1">
                Optional and stored locally; Deskflow does not send email.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Role / Title
            </label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Avatar color
            </label>
            <div className="flex gap-2">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setAvatarColor(c.hex)}
                  aria-label={`Avatar color ${c.name}`}
                  className={`w-7 h-7 rounded-full border-2 ${
                    avatarColor === c.hex
                      ? 'border-text-primary scale-110'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" size="sm" loading={busy}>
              Save Profile
            </Button>
          </div>
        </form>
      )}

      {/* Data & Backup */}
      {tab === 'data' && (
        <div className="space-y-5">
          {/* Export & Import */}
          <div className="rounded-xl bg-surface border border-border p-5 space-y-4 shadow-df-sm">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Export &amp; Restore Backup
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Download a complete JSON snapshot of your current workspace or restore
                from a previously exported backup.
              </p>
            </div>

            {importError && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                {importError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="sm"
                onClick={handleExport}
                loading={busy}
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON Backup
              </Button>

              <label className="inline-flex items-center gap-2 h-8 px-3 rounded-md bg-elevated hover:bg-hover border border-border-strong text-xs font-medium text-text-primary cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                Import JSON Backup
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-border space-y-2.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
                <h4 className="text-xs font-semibold text-text-primary">
                  Export CSV
                </h4>
              </div>
              <p className="text-[11px] text-text-secondary">
                Readable spreadsheet copies for each record type. The JSON backup
                above remains the lossless format for restoring a workspace.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {(['tasks', 'projects', 'notes', 'events'] as const).map((entity) => (
                  <Button
                    key={entity}
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleExportCsv(entity)}
                    loading={csvBusy === entity}
                    disabled={csvBusy !== null && csvBusy !== entity}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {CSV_ENTITY_LABELS[entity]} CSV
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* Sample Data Management */}
          <div className="rounded-xl bg-surface border border-border p-5 space-y-3 shadow-df-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Sample Workspace Data
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Sample projects, tasks, notes, and events are clearly tagged and can
                  be added or removed without affecting your personal items.
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                  hasSampleData
                    ? 'bg-accent-soft text-accent'
                    : 'bg-elevated text-text-muted'
                }`}
              >
                {hasSampleData ? 'Loaded' : 'Not loaded'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!hasSampleData && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleLoadSample}
                  loading={busy}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Load Sample Data
                </Button>
              )}
              {hasSampleData && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setClearSampleConfirm(true)}
                  loading={busy}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Sample Data
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={clearSampleConfirm}
        onClose={() => setClearSampleConfirm(false)}
        onConfirm={handleClearSample}
        title="Remove sample data"
        message="This will remove all sample projects, tasks, notes, and events from this workspace. Your own created data will not be touched."
        confirmLabel="Remove Sample Data"
      />

      <Modal
        open={Boolean(pendingImport)}
        onClose={() => {
          if (busy) return;
          setPendingImport(null);
          setImportPreview(null);
          setReplaceConfirmed(false);
        }}
        title="Import workspace backup"
        description="Review the preview before anything is written."
        size="md"
      >
        <div className="p-5 space-y-4">
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            role="radiogroup"
            aria-label="Import mode"
          >
            <button
              type="button"
              role="radio"
              aria-checked={importMode === 'merge'}
              onClick={() => {
                setImportMode('merge');
                setReplaceConfirmed(false);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                importMode === 'merge'
                  ? 'border-accent bg-accent-soft/40'
                  : 'border-border bg-elevated/40 hover:bg-hover'
              }`}
            >
              <span className="block text-xs font-semibold text-text-primary">
                Merge (recommended)
              </span>
              <span className="block text-[11px] text-text-secondary mt-1 leading-relaxed">
                Add new items and keep everything already in this workspace. Exact
                duplicates are skipped.
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={importMode === 'replace'}
              onClick={() => setImportMode('replace')}
              className={`p-3 rounded-lg border text-left transition-colors ${
                importMode === 'replace'
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : 'border-border bg-elevated/40 hover:bg-hover'
              }`}
            >
              <span className="block text-xs font-semibold text-text-primary">
                Replace everything
              </span>
              <span className="block text-[11px] text-text-secondary mt-1 leading-relaxed">
                Delete the current workspace items and restore the backup exactly.
              </span>
            </button>
          </div>

          {!importPreview ? (
            <p className="text-xs text-text-muted">Preparing preview…</p>
          ) : (
            <div className="rounded-lg bg-elevated/60 border border-border p-3 space-y-2">
              <p className="text-xs font-medium text-text-primary">
                {importMode === 'merge' ? 'Will add' : 'Will restore'}
              </p>
              <p className="text-[11px] text-text-secondary">
                {importSummary(importPreview.wouldImport)}
              </p>
              {skippedTotal(importPreview.skipped) > 0 && (
                <p className="text-[11px] text-amber-400">
                  {skippedTotal(importPreview.skipped)} existing item(s) will be
                  skipped as duplicates.
                </p>
              )}
              {importPreview.warnings.map((warning) => (
                <p
                  key={warning}
                  className="text-[11px] text-amber-400 flex items-start gap-1.5"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                  {warning}
                </p>
              ))}
            </div>
          )}

          {importMode === 'replace' && (
            <label className="flex items-start gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceConfirmed}
                onChange={(e) => setReplaceConfirmed(e.target.checked)}
                aria-label="Confirm replacing workspace data"
                className="mt-0.5 accent-[var(--df-accent)]"
              />
              I understand every current task, project, note, folder, and event in
              this workspace will be permanently replaced.
            </label>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setPendingImport(null);
                setImportPreview(null);
                setReplaceConfirmed(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={importMode === 'replace' ? 'danger' : 'primary'}
              size="sm"
              onClick={() => void handleConfirmImport()}
              loading={busy}
              disabled={
                !importPreview || (importMode === 'replace' && !replaceConfirmed)
              }
            >
              {importMode === 'merge' ? 'Merge Backup' : 'Replace Workspace'}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteWsConfirm}
        onClose={() => setDeleteWsConfirm(false)}
        onConfirm={handleDeleteWorkspace}
        title="Delete workspace"
        message={`Delete "${activeWorkspace?.name}" and all projects, tasks, notes, and events inside it?`}
        confirmLabel="Delete Workspace"
      />
    </div>
  );
}
