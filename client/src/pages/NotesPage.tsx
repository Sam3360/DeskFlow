import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  FileText,
  Folder,
  FolderPlus,
  Loader2,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Note, NoteFolder, Project } from '@shared/types';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';
import { RichTextEditor } from '@/components/notes/RichTextEditor';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { PageSkeleton } from '@/components/ui/Skeleton';

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

export function NotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeWorkspaceId, dataVersion, bumpDataVersion, notify } = useDeskflow();

  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const [folderFilter, setFolderFilter] = useState<'ALL' | 'ARCHIVED' | string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    searchParams.get('noteId')
  );

  // Editor draft state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState<Record<string, unknown>>({
    type: 'doc',
    content: [{ type: 'paragraph' }],
  });
  const [draftPlainText, setDraftPlainText] = useState('');
  const [draftFolderId, setDraftFolderId] = useState<string>('');
  const [draftProjectId, setDraftProjectId] = useState<string>('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('saved');

  const [newFolderModal, setNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<NoteFolder | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);

  const loadData = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const [notesRes, foldersRes, projectsRes] = await Promise.all([
        api.getNotes({
          workspaceId: activeWorkspaceId,
          archived: folderFilter === 'ARCHIVED',
          ...(folderFilter !== 'ALL' && folderFilter !== 'ARCHIVED'
            ? { folderId: folderFilter }
            : {}),
          search,
        }),
        api.getNoteFolders(activeWorkspaceId),
        api.getProjects(activeWorkspaceId),
      ]);
      setNotes(notesRes.notes);
      setFolders(foldersRes.folders);
      setProjects(projectsRes.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load notes');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, folderFilter, search, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  // Warn user before leaving page with unsaved edits
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  // Sync URL query param noteId
  useEffect(() => {
    const qNoteId = searchParams.get('noteId');
    if (qNoteId && qNoteId !== selectedNoteId) {
      setSelectedNoteId(qNoteId);
    }
  }, [searchParams, selectedNoteId]);

  // Populate draft whenever selected note ID changes
  useEffect(() => {
    if (!selectedNote) return;
    setDraftTitle(selectedNote.title);
    setDraftContent(selectedNote.content);
    setDraftPlainText(selectedNote.plainText);
    setDraftFolderId(selectedNote.folderId ?? '');
    setDraftProjectId(selectedNote.projectId ?? '');
    setDraftTags(selectedNote.tags);
    setSaveState('saved');
    dirtyRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNote?.id]);

  const persistNote = useCallback(
    async (
      noteId: string,
      patch: {
        title: string;
        content: Record<string, unknown>;
        plainText: string;
        folderId: string | null;
        projectId: string | null;
        tags: string[];
      }
    ) => {
      setSaveState('saving');
      try {
        const { note: updated } = await api.updateNote(noteId, {
          title: patch.title.trim() || 'Untitled Note',
          content: patch.content,
          plainText: patch.plainText,
          folderId: patch.folderId,
          projectId: patch.projectId,
          tags: patch.tags,
        });
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setSaveState('saved');
        dirtyRef.current = false;
      } catch {
        setSaveState('error');
      }
    },
    []
  );

  const scheduleAutosave = useCallback(
    (next: {
      title: string;
      content: Record<string, unknown>;
      plainText: string;
      folderId: string;
      projectId: string;
      tags: string[];
    }) => {
      if (!selectedNoteId) return;
      dirtyRef.current = true;
      setSaveState('unsaved');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      const targetId = selectedNoteId;
      saveTimerRef.current = window.setTimeout(() => {
        void persistNote(targetId, {
          title: next.title,
          content: next.content,
          plainText: next.plainText,
          folderId: next.folderId || null,
          projectId: next.projectId || null,
          tags: next.tags,
        });
      }, 650);
    },
    [selectedNoteId, persistNote]
  );

  const selectNote = async (note: Note) => {
    if (dirtyRef.current && selectedNoteId && selectedNoteId !== note.id) {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      await persistNote(selectedNoteId, {
        title: draftTitle,
        content: draftContent,
        plainText: draftPlainText,
        folderId: draftFolderId || null,
        projectId: draftProjectId || null,
        tags: draftTags,
      });
    }
    setSelectedNoteId(note.id);
    setSearchParams({ noteId: note.id });
  };

  const handleCreateNote = async () => {
    try {
      const { note } = await api.createNote({
        workspaceId: activeWorkspaceId,
        title: 'Untitled Note',
        folderId:
          folderFilter !== 'ALL' && folderFilter !== 'ARCHIVED'
            ? folderFilter
            : null,
      });
      setNotes((prev) => [note, ...prev]);
      setSelectedNoteId(note.id);
      setSearchParams({ noteId: note.id });
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to create note');
    }
  };

  const handleTogglePin = async (note: Note) => {
    try {
      const { note: updated } = await api.updateNote(note.id, {
        pinned: !note.pinned,
      });
      setNotes((prev) =>
        prev
          .map((n) => (n.id === updated.id ? updated : n))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned))
      );
      notify('info', updated.pinned ? 'Note pinned' : 'Note unpinned');
    } catch {
      notify('error', 'Failed to update note');
    }
  };

  const handleToggleArchive = async (note: Note) => {
    try {
      await api.updateNote(note.id, { archived: !note.archived });
      notify('success', note.archived ? 'Note restored' : 'Note archived');
      if (selectedNoteId === note.id) {
        setSelectedNoteId(null);
        setSearchParams({});
      }
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to update note');
    }
  };

  const handleDeleteNote = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteNote(deleteTarget.id);
      notify('success', 'Note deleted');
      if (selectedNoteId === deleteTarget.id) {
        setSelectedNoteId(null);
        setSearchParams({});
      }
      setDeleteTarget(null);
      bumpDataVersion();
    } catch {
      notify('error', 'Failed to delete note');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await api.createNoteFolder({
        workspaceId: activeWorkspaceId,
        name: newFolderName.trim(),
      });
      setNewFolderName('');
      setNewFolderModal(false);
      notify('success', 'Folder created');
      void loadData();
    } catch {
      notify('error', 'Failed to create folder');
    }
  };

  const handleDeleteFolder = async () => {
    if (!deleteFolderTarget) return;
    try {
      await api.deleteNoteFolder(deleteFolderTarget.id);
      if (folderFilter === deleteFolderTarget.id) setFolderFilter('ALL');
      setDeleteFolderTarget(null);
      notify('success', 'Folder deleted');
      void loadData();
    } catch {
      notify('error', 'Failed to delete folder');
    }
  };

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || draftTags.includes(clean)) {
      setTagInput('');
      return;
    }
    const nextTags = [...draftTags, clean];
    setDraftTags(nextTags);
    setTagInput('');
    scheduleAutosave({
      title: draftTitle,
      content: draftContent,
      plainText: draftPlainText,
      folderId: draftFolderId,
      projectId: draftProjectId,
      tags: nextTags,
    });
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-8.5rem)]">
      {/* Folders & Note List Pane */}
      <div className="lg:col-span-4 xl:col-span-4 flex flex-col rounded-xl bg-surface border border-border overflow-hidden">
        <div className="p-3 border-b border-border space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary">Notes</h2>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setNewFolderModal(true)}
                title="New Folder"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="primary" onClick={handleCreateNote}>
                <Plus className="w-3.5 h-3.5" />
                New Note
              </Button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-elevated border border-border text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          {/* Folder Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFolderFilter('ALL')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                folderFilter === 'ALL'
                  ? 'bg-accent-soft text-accent'
                  : 'bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              All Notes
            </button>
            {folders.map((f) => (
              <div key={f.id} className="inline-flex items-center group">
                <button
                  type="button"
                  onClick={() => setFolderFilter(f.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    folderFilter === f.id
                      ? 'bg-accent-soft text-accent'
                      : 'bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Folder className="w-3 h-3" />
                  {f.name}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteFolderTarget(f)}
                  aria-label={`Delete folder ${f.name}`}
                  className="ml-0.5 p-0.5 text-text-muted hover:text-rose-400 opacity-0 group-hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setFolderFilter('ARCHIVED')}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                folderFilter === 'ARCHIVED'
                  ? 'bg-accent-soft text-accent'
                  : 'bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              Archived
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border">
          {notes.length === 0 ? (
            <div className="p-5">
              <EmptyState
                compact
                icon={FileText}
                title="No notes here"
                description="Create a new note to capture specs, checklists, or meeting summaries."
                action={
                  <Button size="sm" variant="secondary" onClick={handleCreateNote}>
                    Create Note
                  </Button>
                }
              />
            </div>
          ) : (
            notes.map((note) => {
              const active = note.id === selectedNoteId;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => void selectNote(note)}
                  className={`w-full text-left p-3.5 transition-colors ${
                    active ? 'bg-accent-soft/60' : 'hover:bg-hover/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-text-primary truncate">
                      {note.title}
                    </p>
                    {note.pinned && (
                      <Pin className="w-3 h-3 text-accent shrink-0 mt-0.5" />
                    )}
                  </div>
                  <p className="text-[11px] text-text-secondary mt-1 line-clamp-2">
                    {note.plainText || 'Empty note'}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2 text-[10px] text-text-muted">
                    <span>
                      {note.project ? note.project.name : 'General'}
                    </span>
                    <span>
                      {new Date(note.updatedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Rich-Text Editor Pane */}
      <div className="lg:col-span-8 xl:col-span-8 flex flex-col rounded-xl bg-surface border border-border overflow-hidden">
        {!selectedNote ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <EmptyState
              icon={FileText}
              title="Select or create a note"
              description="Notes autosave automatically with full rich-text headings, checklists, links, and code blocks."
              action={
                <Button variant="primary" size="sm" onClick={handleCreateNote}>
                  <Plus className="w-3.5 h-3.5" />
                  Create New Note
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Note Top Metadata Bar */}
            <div className="px-5 py-3.5 border-b border-border space-y-3">
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setDraftTitle(nextTitle);
                    scheduleAutosave({
                      title: nextTitle,
                      content: draftContent,
                      plainText: draftPlainText,
                      folderId: draftFolderId,
                      projectId: draftProjectId,
                      tags: draftTags,
                    });
                  }}
                  placeholder="Note title..."
                  aria-label="Note title"
                  className="flex-1 bg-transparent text-lg font-semibold text-text-primary placeholder:text-text-muted focus:outline-none"
                />

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] text-text-muted mr-2">
                    {saveState === 'saving' && (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Saving...
                      </>
                    )}
                    {saveState === 'saved' && (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Saved
                      </>
                    )}
                    {saveState === 'unsaved' && 'Unsaved changes'}
                    {saveState === 'error' && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistNote(selectedNote.id, {
                            title: draftTitle,
                            content: draftContent,
                            plainText: draftPlainText,
                            folderId: draftFolderId || null,
                            projectId: draftProjectId || null,
                            tags: draftTags,
                          })
                        }
                        className="text-rose-400 underline"
                      >
                        Retry save
                      </button>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleTogglePin(selectedNote)}
                    title={selectedNote.pinned ? 'Unpin note' : 'Pin note'}
                    aria-label={selectedNote.pinned ? 'Unpin note' : 'Pin note'}
                    className={`p-1.5 rounded-md transition-colors ${
                      selectedNote.pinned
                        ? 'bg-accent-soft text-accent'
                        : 'text-text-secondary hover:text-text-primary hover:bg-hover'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleArchive(selectedNote)}
                    title={selectedNote.archived ? 'Restore note' : 'Archive note'}
                    aria-label={selectedNote.archived ? 'Restore note' : 'Archive note'}
                    className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
                  >
                    {selectedNote.archived ? (
                      <ArchiveRestore className="w-4 h-4" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedNote)}
                    title="Delete note"
                    aria-label="Delete note"
                    className="p-1.5 rounded-md text-text-secondary hover:text-rose-400 hover:bg-hover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Folder, Project, and Tags Row */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Note folder"
                  value={draftFolderId}
                  onChange={(e) => {
                    const nextFolder = e.target.value;
                    setDraftFolderId(nextFolder);
                    scheduleAutosave({
                      title: draftTitle,
                      content: draftContent,
                      plainText: draftPlainText,
                      folderId: nextFolder,
                      projectId: draftProjectId,
                      tags: draftTags,
                    });
                  }}
                  className="h-7 px-2 rounded-md bg-elevated border border-border text-[11px] text-text-primary"
                >
                  <option value="">No folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Folder: {f.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Note project"
                  value={draftProjectId}
                  onChange={(e) => {
                    const nextProject = e.target.value;
                    setDraftProjectId(nextProject);
                    scheduleAutosave({
                      title: draftTitle,
                      content: draftContent,
                      plainText: draftPlainText,
                      folderId: draftFolderId,
                      projectId: nextProject,
                      tags: draftTags,
                    });
                  }}
                  className="h-7 px-2 rounded-md bg-elevated border border-border text-[11px] text-text-primary"
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Project: {p.name}
                    </option>
                  ))}
                </select>

                {draftTags.map((tag) => (
                  <Badge
                    key={tag}
                    className="bg-accent-soft text-accent border-accent/20"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => {
                        const nextTags = draftTags.filter((t) => t !== tag);
                        setDraftTags(nextTags);
                        scheduleAutosave({
                          title: draftTitle,
                          content: draftContent,
                          plainText: draftPlainText,
                          folderId: draftFolderId,
                          projectId: draftProjectId,
                          tags: nextTags,
                        });
                      }}
                      aria-label={`Remove tag ${tag}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </Badge>
                ))}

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
                  placeholder="+ tag"
                  className="h-7 w-24 px-2 rounded-md bg-elevated border border-border text-[11px] text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <RichTextEditor
              noteId={selectedNote.id}
              initialContent={selectedNote.content}
              onChange={(content, plainText) => {
                setDraftContent(content);
                setDraftPlainText(plainText);
                scheduleAutosave({
                  title: draftTitle,
                  content,
                  plainText,
                  folderId: draftFolderId,
                  projectId: draftProjectId,
                  tags: draftTags,
                });
              }}
            />
          </>
        )}
      </div>

      <Modal
        open={newFolderModal}
        onClose={() => setNewFolderModal(false)}
        title="New Folder"
        size="sm"
      >
        <form onSubmit={handleCreateFolder} className="p-5 space-y-4">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g., Architecture Docs"
            autoFocus
            className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setNewFolderModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Create Folder
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteNote}
        title="Delete note"
        message={`Delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Note"
      />

      <ConfirmDialog
        open={Boolean(deleteFolderTarget)}
        onClose={() => setDeleteFolderTarget(null)}
        onConfirm={handleDeleteFolder}
        title="Delete folder"
        message={`Delete folder "${deleteFolderTarget?.name}"? Notes inside will remain uncategorized.`}
        confirmLabel="Delete Folder"
      />
    </div>
  );
}
