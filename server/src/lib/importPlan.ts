import type { Prisma } from '@prisma/client';
import type {
  BackupPayload,
  ImportCounts,
  ImportMode,
} from '../../../shared/types.js';

type PayloadProject = BackupPayload['projects'][number];
type PayloadTask = BackupPayload['tasks'][number];
type PayloadFolder = BackupPayload['noteFolders'][number];
type PayloadNote = BackupPayload['notes'][number];
type PayloadEvent = BackupPayload['events'][number];

const normalize = (value: string) => value.trim().toLowerCase();

export interface ExistingIndex {
  projectIdByName: Map<string, string>;
  folderIdByName: Map<string, string>;
  taskKeys: Set<string>;
  noteKeys: Set<string>;
  eventKeys: Set<string>;
}

export function emptyCounts(): ImportCounts {
  return { projects: 0, noteFolders: 0, tasks: 0, notes: 0, events: 0 };
}

/**
 * Merge duplicates are matched on human-meaningful fields because imported
 * records get fresh ids. Anything the user has edited differently is kept.
 */
export const taskKey = (
  projectName: string | null,
  title: string,
  dueDate: string | null
) => `${normalize(projectName ?? '')}|${normalize(title)}|${dueDate ?? ''}`;

export const noteKey = (folderName: string | null, title: string) =>
  `${normalize(folderName ?? '')}|${normalize(title)}`;

export const eventKey = (title: string, date: string) =>
  `${normalize(title)}|${date}`;

export async function buildExistingIndex(
  tx: Prisma.TransactionClient,
  workspaceId: string
): Promise<ExistingIndex> {
  const [projects, folders, tasks, notes, events] = await Promise.all([
    tx.project.findMany({
      where: { workspaceId },
      select: { id: true, name: true },
    }),
    tx.noteFolder.findMany({
      where: { workspaceId },
      select: { id: true, name: true },
    }),
    tx.task.findMany({
      where: { workspaceId },
      select: {
        title: true,
        dueDate: true,
        project: { select: { name: true } },
      },
    }),
    tx.note.findMany({
      where: { workspaceId },
      select: { title: true, folder: { select: { name: true } } },
    }),
    tx.calendarEvent.findMany({
      where: { workspaceId },
      select: { title: true, date: true },
    }),
  ]);

  return {
    projectIdByName: new Map(projects.map((p) => [normalize(p.name), p.id])),
    folderIdByName: new Map(folders.map((f) => [normalize(f.name), f.id])),
    taskKeys: new Set(
      tasks.map((t) => taskKey(t.project?.name ?? null, t.title, t.dueDate))
    ),
    noteKeys: new Set(notes.map((n) => noteKey(n.folder?.name ?? null, n.title))),
    eventKeys: new Set(events.map((e) => eventKey(e.title, e.date))),
  };
}

export interface ImportPlan {
  mode: ImportMode;
  projects: Array<{ item: PayloadProject; existingId: string | null }>;
  folders: Array<{ item: PayloadFolder; existingId: string | null }>;
  tasks: PayloadTask[];
  notes: PayloadNote[];
  events: PayloadEvent[];
  skipped: ImportCounts;
  unlinkedReferences: number;
  warnings: string[];
}

/**
 * Builds the exact set of operations an import will perform. Preview mode uses
 * the same plan without writing, so the summary can never disagree with the
 * applied import.
 */
export function buildImportPlan(
  payload: BackupPayload,
  existing: ExistingIndex,
  mode: ImportMode
): ImportPlan {
  const merge = mode === 'merge';
  const skipped = emptyCounts();
  const warnings: string[] = [];
  let unlinkedReferences = 0;

  const projectNameById = new Map(payload.projects.map((p) => [p.id, p.name]));
  const folderNameById = new Map(payload.noteFolders.map((f) => [f.id, f.name]));

  const seenTaskKeys = merge ? new Set(existing.taskKeys) : new Set<string>();
  const seenNoteKeys = merge ? new Set(existing.noteKeys) : new Set<string>();
  const seenEventKeys = merge ? new Set(existing.eventKeys) : new Set<string>();

  const projects = payload.projects.map((item) => {
    const existingId = merge
      ? existing.projectIdByName.get(normalize(item.name)) ?? null
      : null;
    if (existingId) skipped.projects += 1;
    return { item, existingId };
  });

  const folders = payload.noteFolders.map((item) => {
    const existingId = merge
      ? existing.folderIdByName.get(normalize(item.name)) ?? null
      : null;
    if (existingId) skipped.noteFolders += 1;
    return { item, existingId };
  });

  const tasks = payload.tasks.filter((item) => {
    if (item.projectId && !projectNameById.has(item.projectId)) {
      unlinkedReferences += 1;
    }
    const key = taskKey(
      item.projectId ? projectNameById.get(item.projectId) ?? null : null,
      item.title,
      item.dueDate
    );
    // Replace mode restores the backup exactly; only merge deduplicates.
    if (merge && seenTaskKeys.has(key)) {
      skipped.tasks += 1;
      return false;
    }
    if (merge) seenTaskKeys.add(key);
    return true;
  });

  const notes = payload.notes.filter((item) => {
    if (item.folderId && !folderNameById.has(item.folderId)) {
      unlinkedReferences += 1;
    }
    if (item.projectId && !projectNameById.has(item.projectId)) {
      unlinkedReferences += 1;
    }
    const key = noteKey(
      item.folderId ? folderNameById.get(item.folderId) ?? null : null,
      item.title
    );
    if (merge && seenNoteKeys.has(key)) {
      skipped.notes += 1;
      return false;
    }
    if (merge) seenNoteKeys.add(key);
    return true;
  });

  const events = payload.events.filter((item) => {
    if (item.projectId && !projectNameById.has(item.projectId)) {
      unlinkedReferences += 1;
    }
    const key = eventKey(item.title, item.date);
    if (merge && seenEventKeys.has(key)) {
      skipped.events += 1;
      return false;
    }
    if (merge) seenEventKeys.add(key);
    return true;
  });

  if (!merge) {
    warnings.push(
      'Replace mode deletes all current tasks, projects, notes, folders, and events in this workspace before importing.'
    );
  }

  const skippedTotal =
    skipped.projects +
    skipped.noteFolders +
    skipped.tasks +
    skipped.notes +
    skipped.events;
  if (skippedTotal > 0) {
    warnings.push(
      `${skippedTotal} item(s) already exist in this workspace and will be skipped.`
    );
  }
  if (unlinkedReferences > 0) {
    warnings.push(
      `${unlinkedReferences} item(s) reference projects or folders that are not in this backup and will be imported without that link.`
    );
  }

  return {
    mode,
    projects,
    folders,
    tasks,
    notes,
    events,
    skipped,
    unlinkedReferences,
    warnings,
  };
}

export function planImportCounts(plan: ImportPlan): ImportCounts {
  return {
    projects: plan.projects.filter((p) => !p.existingId).length,
    noteFolders: plan.folders.filter((f) => !f.existingId).length,
    tasks: plan.tasks.length,
    notes: plan.notes.length,
    events: plan.events.length,
  };
}
