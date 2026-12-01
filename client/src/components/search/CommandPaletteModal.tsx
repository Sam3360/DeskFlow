import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckSquare,
  Command,
  FileText,
  FolderKanban,
  Moon,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { SearchResults } from '@shared/types';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';
import { Modal } from '@/components/ui/Modal';

export function CommandPaletteModal() {
  const navigate = useNavigate();
  const {
    activeWorkspaceId,
    commandPaletteOpen,
    setCommandPaletteOpen,
    openQuickTask,
    setQuickProjectOpen,
    profile,
    updateProfile,
    bumpDataVersion,
    notify,
  } = useDeskflow();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery('');
      setResults(null);
      return;
    }
  }, [commandPaletteOpen]);

  useEffect(() => {
    if (!commandPaletteOpen || !activeWorkspaceId) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.search(activeWorkspaceId, trimmed);
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [query, commandPaletteOpen, activeWorkspaceId]);

  const close = () => setCommandPaletteOpen(false);

  const quickActions = useMemo(
    () => [
      {
        id: 'new-task',
        label: 'Create New Task',
        icon: Plus,
        action: () => {
          close();
          openQuickTask();
        },
      },
      {
        id: 'new-project',
        label: 'Create New Project',
        icon: FolderKanban,
        action: () => {
          close();
          setQuickProjectOpen(true);
        },
      },
      {
        id: 'new-note',
        label: 'Create New Note',
        icon: FileText,
        action: async () => {
          close();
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
        },
      },
      {
        id: 'toggle-theme',
        label: `Switch to ${profile?.theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        icon: Moon,
        action: async () => {
          close();
          await updateProfile({
            theme: profile?.theme === 'dark' ? 'light' : 'dark',
          });
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeWorkspaceId, profile?.theme]
  );

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quickActions;
    return quickActions.filter((a) => a.label.toLowerCase().includes(q));
  }, [query, quickActions]);

  const hasAnyResults =
    results &&
    (results.tasks.length > 0 ||
      results.projects.length > 0 ||
      results.notes.length > 0 ||
      results.events.length > 0);

  return (
    <Modal
      open={commandPaletteOpen}
      onClose={close}
      size="lg"
      hideHeader
      title="Search and Command Palette"
    >
      <div className="flex flex-col max-h-[75vh]">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
          <Search className="w-4 h-4 text-text-muted shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, projects, notes, events, or run a command..."
            autoFocus
            className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded text-text-muted hover:text-text-primary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-elevated border border-border text-text-muted">
            ESC
          </kbd>
        </div>

        <div className="overflow-y-auto p-3 space-y-4">
          {searching && (
            <p className="text-xs text-text-muted px-2 py-2">Searching...</p>
          )}

          {!searching && query.trim() && results && !hasAnyResults && filteredActions.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm font-medium text-text-primary">
                No matching results for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-text-muted mt-1">
                Try another keyword across tasks, projects, notes, or events.
              </p>
            </div>
          )}

          {results && results.tasks.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Tasks
              </p>
              <div className="space-y-0.5">
                {results.tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      close();
                      navigate('/tasks');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CheckSquare className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span className="text-xs font-medium text-text-primary truncate">
                        {task.title}
                      </span>
                    </span>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {task.project?.name ?? task.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results && results.projects.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Projects
              </p>
              <div className="space-y-0.5">
                {results.projects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      close();
                      navigate(`/projects/${proj.id}`);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <FolderKanban
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: proj.color }}
                      />
                      <span className="text-xs font-medium text-text-primary truncate">
                        {proj.name}
                      </span>
                    </span>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {proj.progress}% complete
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results && results.notes.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Notes
              </p>
              <div className="space-y-0.5">
                {results.notes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => {
                      close();
                      navigate(`/notes?noteId=${note.id}`);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="text-xs font-medium text-text-primary truncate">
                        {note.title}
                      </span>
                    </span>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {note.project?.name ?? 'Note'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results && results.events.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Calendar Events
              </p>
              <div className="space-y-0.5">
                {results.events.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      close();
                      navigate('/calendar');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-xs font-medium text-text-primary truncate">
                        {ev.title}
                      </span>
                    </span>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {ev.date}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredActions.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Quick Actions
              </p>
              <div className="space-y-0.5">
                {filteredActions.map(({ id, label, icon: Icon, action }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void action()}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-hover transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-text-secondary shrink-0" />
                    <span className="text-xs font-medium text-text-primary">
                      {label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!query && (
            <div className="pt-2 border-t border-border flex items-center justify-between px-2 text-[11px] text-text-muted">
              <span className="inline-flex items-center gap-1">
                <Command className="w-3 h-3" /> Tip: Search tasks, projects, notes, and events
              </span>
              <span>Shortcut: Ctrl+K</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
