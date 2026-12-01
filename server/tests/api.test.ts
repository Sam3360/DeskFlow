import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { addDays, todayStr } from '../../shared/dates.js';

describe('Deskflow API integration tests', () => {
  const testDbPath = path.join(
    os.tmpdir(),
    `deskflow-api-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`
  );
  let prisma: PrismaClient;
  let app: ReturnType<typeof createApp>;
  let workspaceId = '';

  beforeAll(async () => {
    prisma = new PrismaClient({
      datasources: { db: { url: `file:${testDbPath}` } },
    });
    await prisma.$connect();

    // Apply every migration in order so the test schema matches production.
    const migrationsRoot = path.resolve(process.cwd(), 'prisma/migrations');
    const migrationDirs = fs
      .readdirSync(migrationsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const dir of migrationDirs) {
      const sqlPath = path.join(migrationsRoot, dir, 'migration.sql');
      if (!fs.existsSync(sqlPath)) continue;
      const migrationSql = fs.readFileSync(sqlPath, 'utf-8');
      const statements = migrationSql
        .split(/;\s*\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await prisma.$executeRawUnsafe(`${stmt};`);
      }
    }

    app = createApp(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  it('bootstraps a single-user local workspace without inserting duplicate sample data', async () => {
    const res1 = await request(app).get('/api/bootstrap').expect(200);
    // A fresh install has no invented identity: onboarding collects it.
    expect(res1.body.profile.name).toBe('');
    expect(res1.body.profile.email).toBe('');
    expect(res1.body.workspaces).toHaveLength(1);
    expect(res1.body.hasSampleData).toBe(false);
    workspaceId = res1.body.activeWorkspaceId;

    const res2 = await request(app).get('/api/bootstrap').expect(200);
    expect(res2.body.workspaces).toHaveLength(1);
    expect(res2.body.activeWorkspaceId).toBe(workspaceId);
  });

  it('collects the profile identity on first run without seeding a placeholder user', async () => {
    const updated = await request(app)
      .patch('/api/profile')
      .send({ name: 'Sam Rivera', email: 'sam@example.com' })
      .expect(200);
    expect(updated.body.profile.name).toBe('Sam Rivera');
    expect(updated.body.profile.email).toBe('sam@example.com');

    // Email is optional and can be cleared; invalid values are still rejected.
    const cleared = await request(app)
      .patch('/api/profile')
      .send({ email: '' })
      .expect(200);
    expect(cleared.body.profile.email).toBe('');

    const invalid = await request(app)
      .patch('/api/profile')
      .send({ email: 'not-an-email' })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    // Repeated bootstrap must reuse the same profile, never create another user.
    const boot = await request(app).get('/api/bootstrap').expect(200);
    expect(boot.body.profile.id).toBe(updated.body.profile.id);
    expect(boot.body.profile.name).toBe('Sam Rivera');
  });

  it('validates inputs and returns 400 / 404 errors gracefully', async () => {
    const badTask = await request(app)
      .post('/api/tasks')
      .send({ workspaceId, title: '   ' })
      .expect(400);
    expect(badTask.body.error.code).toBe('VALIDATION_ERROR');

    const badDate = await request(app)
      .post('/api/events')
      .send({ workspaceId, title: 'Sync', date: '12-01-2026' })
      .expect(400);
    expect(badDate.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app)
      .patch('/api/tasks/nonexistent-id-123')
      .send({ title: 'Updated' })
      .expect(404);
    expect(missing.body.error.code).toBe('TASK_NOT_FOUND');
  });

  it('creates projects and calculates progress from completed tasks', async () => {
    const projRes = await request(app)
      .post('/api/projects')
      .send({
        workspaceId,
        name: 'Core Platform',
        color: '#22C55E',
        targetDate: '2026-12-20',
      })
      .expect(201);
    const projectId = projRes.body.project.id;
    expect(projRes.body.project.progress).toBe(0);

    // Add two active tasks + one cancelled task
    const t1 = await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        projectId,
        title: 'Build schema',
        status: 'TODO',
        priority: 'HIGH',
        dueDate: '2026-12-05',
      })
      .expect(201);

    await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        projectId,
        title: 'Write API tests',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
      })
      .expect(201);

    await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        projectId,
        title: 'Dropped spike',
        status: 'CANCELLED',
      })
      .expect(201);

    // Complete first task -> progress should be 50% (1 of 2 non-cancelled tasks)
    await request(app)
      .patch(`/api/tasks/${t1.body.task.id}`)
      .send({ status: 'DONE' })
      .expect(200);

    const detail = await request(app).get(`/api/projects/${projectId}`).expect(200);
    expect(detail.body.project.taskCount).toBe(2);
    expect(detail.body.project.completedTaskCount).toBe(1);
    expect(detail.body.project.progress).toBe(50);

    // Reopen first task -> progress returns to 0%
    await request(app)
      .patch(`/api/tasks/${t1.body.task.id}`)
      .send({ status: 'TODO' })
      .expect(200);

    const detailAfter = await request(app)
      .get(`/api/projects/${projectId}`)
      .expect(200);
    expect(detailAfter.body.project.progress).toBe(0);
  });

  it('supports subtasks, bulk updates, editing, and deletion', async () => {
    const created = await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Task with subtasks',
        tags: ['qa', 'core'],
        subtasks: [{ title: 'Step 1', completed: false }],
      })
      .expect(201);

    const taskId = created.body.task.id;
    expect(created.body.task.subtasks).toHaveLength(1);

    const subAdd = await request(app)
      .post(`/api/tasks/${taskId}/subtasks`)
      .send({ title: 'Step 2' })
      .expect(201);

    await request(app)
      .patch(`/api/tasks/${taskId}/subtasks/${subAdd.body.subtask.id}`)
      .send({ completed: true })
      .expect(200);

    await request(app)
      .post('/api/tasks/bulk')
      .send({ ids: [taskId], priority: 'URGENT', status: 'DONE' })
      .expect(200);

    const listRes = await request(app)
      .get(`/api/tasks?workspaceId=${workspaceId}&search=subtasks`)
      .expect(200);
    expect(listRes.body.tasks[0].priority).toBe('URGENT');
    expect(listRes.body.tasks[0].status).toBe('DONE');
    expect(listRes.body.tasks[0].completedAt).toBeTruthy();

    await request(app).delete(`/api/tasks/${taskId}`).expect(200);
    const afterDelete = await request(app)
      .get(`/api/tasks?workspaceId=${workspaceId}&search=subtasks`)
      .expect(200);
    expect(afterDelete.body.tasks).toHaveLength(0);
  });

  it('persists folders, rich-text notes, and calendar events', async () => {
    const folder = await request(app)
      .post('/api/notes/folders')
      .send({ workspaceId, name: 'Engineering' })
      .expect(201);

    const note = await request(app)
      .post('/api/notes')
      .send({
        workspaceId,
        folderId: folder.body.folder.id,
        title: 'Architecture Decisions',
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'SQLite WAL' }] }],
        },
        plainText: 'SQLite WAL',
        tags: ['arch'],
        pinned: true,
      })
      .expect(201);

    await request(app)
      .patch(`/api/notes/${note.body.note.id}`)
      .send({ plainText: 'SQLite WAL updated', title: 'ADR 001' })
      .expect(200);

    const notesList = await request(app)
      .get(`/api/notes?workspaceId=${workspaceId}&search=ADR`)
      .expect(200);
    expect(notesList.body.notes).toHaveLength(1);
    expect(notesList.body.notes[0].pinned).toBe(true);

    const ev = await request(app)
      .post('/api/events')
      .send({
        workspaceId,
        title: 'Design Review',
        date: '2026-12-10',
        startTime: '10:00',
        endTime: '11:00',
        location: 'Room 1',
      })
      .expect(201);

    const evList = await request(app)
      .get(`/api/events?workspaceId=${workspaceId}&start=2026-12-01&end=2026-12-31`)
      .expect(200);
    expect(evList.body.events.some((e: { id: string }) => e.id === ev.body.event.id)).toBe(
      true
    );
  });

  it('searches across tasks, projects, notes, and events and computes dashboard/analytics', async () => {
    const searchRes = await request(app)
      .get(`/api/search?workspaceId=${workspaceId}&q=Review`)
      .expect(200);
    expect(searchRes.body.events.length).toBeGreaterThanOrEqual(1);

    const dash = await request(app)
      .get(`/api/dashboard?workspaceId=${workspaceId}`)
      .expect(200);
    expect(dash.body.stats.totalTasks).toBeGreaterThanOrEqual(2);
    expect(dash.body.stats.activeProjects).toBeGreaterThanOrEqual(1);

    const analytics = await request(app)
      .get(`/api/analytics?workspaceId=${workspaceId}&range=30d`)
      .expect(200);
    expect(analytics.body.summary.totalTasks).toBeGreaterThanOrEqual(2);
    expect(analytics.body.trend.length).toBeGreaterThan(0);
  });

  it('loads and removes sample data without removing user-created items', async () => {
    const firstSeed = await request(app)
      .post(`/api/workspaces/${workspaceId}/sample-data`)
      .expect(200);
    expect(firstSeed.body.inserted).toBe(true);

    // Calling again should not insert duplicates
    const secondSeed = await request(app)
      .post(`/api/workspaces/${workspaceId}/sample-data`)
      .expect(200);
    expect(secondSeed.body.inserted).toBe(false);

    await request(app)
      .delete(`/api/workspaces/${workspaceId}/sample-data`)
      .expect(200);

    const projectsAfter = await request(app)
      .get(`/api/projects?workspaceId=${workspaceId}`)
      .expect(200);
    expect(
      projectsAfter.body.projects.some(
        (p: { name: string }) => p.name === 'Core Platform'
      )
    ).toBe(true);
    expect(
      projectsAfter.body.projects.some((p: { isSample: boolean }) => p.isSample)
    ).toBe(false);
  });

  it('exports workspace JSON backup, rejects invalid imports, and restores cleanly', async () => {
    const exported = await request(app)
      .get(`/api/data/export?workspaceId=${workspaceId}`)
      .expect(200);
    expect(exported.body.app).toBe('deskflow');
    expect(exported.body.projects.length).toBeGreaterThanOrEqual(1);

    // Invalid import payload should fail validation with 400
    await request(app)
      .post(`/api/data/import?workspaceId=${workspaceId}`)
      .send({ invalid: true })
      .expect(400);

    // Valid backup restore succeeds and preserves counts
    const imported = await request(app)
      .post(`/api/data/import?workspaceId=${workspaceId}`)
      .send(exported.body)
      .expect(200);
    expect(imported.body.imported).toBe(true);
    expect(imported.body.counts.projects).toBe(exported.body.projects.length);
    expect(imported.body.counts.tasks).toBe(exported.body.tasks.length);
  });

  it('exports CSV for every entity, escaping values and rejecting unknown entities', async () => {
    await request(app)
      .post('/api/tasks')
      .send({ workspaceId, title: 'CSV "quoted", comma', tags: ['a', 'b'] })
      .expect(201);

    const tasks = await request(app)
      .get(`/api/data/export/csv?workspaceId=${workspaceId}&entity=tasks`)
      .expect(200);
    expect(tasks.headers['content-type']).toContain('text/csv');
    expect(tasks.headers['content-disposition']).toContain('deskflow-tasks-');
    expect(tasks.text.split('\r\n')[0]).toContain('Title,Status,Priority');
    expect(tasks.text).toContain('"CSV ""quoted"", comma"');
    expect(tasks.text).toContain('a; b');

    const expectedHeaders: Record<string, string> = {
      projects: 'Name,Status,Progress',
      notes: 'Title,Folder,Project',
      events: 'Title,Date,Start',
    };
    for (const [entity, header] of Object.entries(expectedHeaders)) {
      const res = await request(app)
        .get(`/api/data/export/csv?workspaceId=${workspaceId}&entity=${entity}`)
        .expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text.split('\r\n')[0]).toContain(header);
    }

    const invalid = await request(app)
      .get(`/api/data/export/csv?workspaceId=${workspaceId}&entity=users`)
      .expect(400);
    expect(invalid.body.error.code).toBe('INVALID_EXPORT_ENTITY');
  });

  it('previews imports and merges without changing existing data or identities', async () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'deskflow',
      profile: {
        name: 'Backup Person',
        email: 'backup@example.com',
        role: 'Owner',
        avatarColor: '#8B7CFF',
        theme: 'dark',
        accentColor: '#8B7CFF',
        sidebarCollapsed: false,
      },
      workspace: {
        name: 'Imported Workspace',
        description: '',
        icon: 'layers',
        color: '#8B7CFF',
        defaultTaskView: 'list',
        weekStartsOn: 1,
      },
      projects: [
        {
          id: 'import-project-1',
          name: 'Import Project',
          description: '',
          color: '#8B7CFF',
          icon: 'folder',
          status: 'ACTIVE',
          startDate: null,
          targetDate: null,
          isSample: false,
        },
      ],
      tasks: [
        {
          id: 'import-task-1',
          projectId: 'import-project-1',
          title: 'Import Task',
          description: '',
          status: 'TODO',
          priority: 'MEDIUM',
          dueDate: null,
          dueTime: null,
          tags: [],
          position: 0,
          recurrence: 'NONE',
          completedAt: null,
          isSample: false,
          subtasks: [],
        },
        {
          id: 'import-task-2',
          projectId: 'import-project-1',
          title: 'Import Task',
          description: '',
          status: 'TODO',
          priority: 'MEDIUM',
          dueDate: null,
          dueTime: null,
          tags: [],
          position: 0,
          recurrence: 'NONE',
          completedAt: null,
          isSample: false,
          subtasks: [],
        },
      ],
      noteFolders: [],
      notes: [],
      events: [],
    };

    const before = await request(app).get('/api/bootstrap').expect(200);
    const taskCountBefore = await prisma.task.count({ where: { workspaceId } });

    const mergePreview = await request(app)
      .post(`/api/data/import/preview?workspaceId=${workspaceId}&mode=merge`)
      .send(payload)
      .expect(200);
    expect(mergePreview.body.mode).toBe('merge');
    expect(mergePreview.body.replacesExisting).toBe(false);
    expect(mergePreview.body.wouldImport).toMatchObject({ projects: 1, tasks: 1 });
    // The second identical task inside the same backup is a duplicate.
    expect(mergePreview.body.skipped.tasks).toBe(1);

    const replacePreview = await request(app)
      .post(`/api/data/import/preview?workspaceId=${workspaceId}&mode=replace`)
      .send(payload)
      .expect(200);
    expect(replacePreview.body.replacesExisting).toBe(true);
    expect(replacePreview.body.skipped.tasks).toBe(0);
    expect(replacePreview.body.warnings.join(' ')).toMatch(/deletes all current/i);

    const invalidMode = await request(app)
      .post(`/api/data/import?workspaceId=${workspaceId}&mode=overwrite`)
      .send(payload)
      .expect(400);
    expect(invalidMode.body.error.code).toBe('INVALID_IMPORT_MODE');

    const merged = await request(app)
      .post(`/api/data/import?workspaceId=${workspaceId}&mode=merge`)
      .send(payload)
      .expect(200);
    expect(merged.body.mode).toBe('merge');
    expect(merged.body.counts).toMatchObject({ projects: 1, tasks: 1 });
    expect(merged.body.skipped.tasks).toBe(1);

    // Existing records and the configured identity are untouched by a merge.
    const after = await request(app).get('/api/bootstrap').expect(200);
    expect(after.body.profile.name).toBe(before.body.profile.name);
    expect(after.body.profile.email).toBe(before.body.profile.email);
    expect(after.body.workspaces[0].name).not.toBe('Imported Workspace');
    expect(await prisma.task.count({ where: { workspaceId } })).toBe(taskCountBefore + 1);

    const project = await prisma.project.findFirst({
      where: { workspaceId, name: 'Import Project' },
    });
    expect(project).toBeTruthy();

    // A second identical merge adds nothing new.
    const mergeAgain = await request(app)
      .post(`/api/data/import?workspaceId=${workspaceId}&mode=merge`)
      .send(payload)
      .expect(200);
    expect(mergeAgain.body.counts).toMatchObject({ projects: 0, tasks: 0 });
    expect(mergeAgain.body.skipped.projects).toBe(1);
    expect(mergeAgain.body.skipped.tasks).toBe(2);
    expect(await prisma.task.count({ where: { workspaceId } })).toBe(taskCountBefore + 1);
  });

  it('schedules the next recurring occurrence once without duplicating it', async () => {
    const dueDate = addDays(todayStr(), 1);
    const created = await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Daily planning review',
        dueDate,
        recurrence: 'DAILY',
        subtasks: [{ title: 'Check inbox', completed: true }],
      })
      .expect(201);

    expect(created.body.task.recurrence).toBe('DAILY');
    expect(created.body.task.seriesId).toBeTruthy();

    const completed = await request(app)
      .patch(`/api/tasks/${created.body.task.id}`)
      .send({ status: 'DONE' })
      .expect(200);

    expect(completed.body.nextOccurrence).toBeTruthy();
    expect(completed.body.nextOccurrence.dueDate).toBe(addDays(dueDate, 1));
    expect(completed.body.nextOccurrence.status).toBe('TODO');
    expect(completed.body.nextOccurrence.completedAt).toBeNull();
    expect(completed.body.nextOccurrence.subtasks[0].completed).toBe(false);

    // Reopening and completing again must not create a second copy
    await request(app)
      .patch(`/api/tasks/${created.body.task.id}`)
      .send({ status: 'TODO' })
      .expect(200);
    const completedAgain = await request(app)
      .patch(`/api/tasks/${created.body.task.id}`)
      .send({ status: 'DONE' })
      .expect(200);
    expect(completedAgain.body.nextOccurrence).toBeNull();

    const list = await request(app)
      .get(`/api/tasks?workspaceId=${workspaceId}&search=Daily planning review`)
      .expect(200);
    expect(list.body.tasks).toHaveLength(2);
  });

  it('duplicates, archives, and filters tasks by label and due window', async () => {
    const today = todayStr();
    const created = await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Filter target task',
        dueDate: today,
        tags: ['focus'],
      })
      .expect(201);

    const duplicated = await request(app)
      .post(`/api/tasks/${created.body.task.id}/duplicate`)
      .expect(201);
    expect(duplicated.body.task.title).toBe('Filter target task (copy)');
    expect(duplicated.body.task.recurrence).toBe('NONE');

    await request(app)
      .patch(`/api/tasks/${duplicated.body.task.id}`)
      .send({ archived: true })
      .expect(200);

    const active = await request(app)
      .get(`/api/tasks?workspaceId=${workspaceId}&search=Filter target task`)
      .expect(200);
    expect(active.body.tasks).toHaveLength(1);

    const archived = await request(app)
      .get(
        `/api/tasks?workspaceId=${workspaceId}&search=Filter target task&archived=true`
      )
      .expect(200);
    expect(archived.body.tasks).toHaveLength(1);
    expect(archived.body.tasks[0].archived).toBe(true);

    const filtered = await request(app)
      .get(
        `/api/tasks?workspaceId=${workspaceId}&due=today&tag=focus&search=Filter target`
      )
      .expect(200);
    expect(filtered.body.tasks).toHaveLength(1);
    expect(filtered.body.tasks[0].tags).toContain('focus');
  });

  it('persists manual Kanban ordering and keeps cross-column moves consistent', async () => {
    const boardIds: string[] = [];
    for (const title of ['Board card A', 'Board card B', 'Board card C']) {
      const created = await request(app)
        .post('/api/tasks')
        .send({ workspaceId, title, status: 'BACKLOG' })
        .expect(201);
      boardIds.push(created.body.task.id);
    }

    // Reorder within the column: C, A, B
    await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'BACKLOG', orderedIds: [boardIds[2], boardIds[0], boardIds[1]] })
      .expect(200);

    const readOrder = async () => {
      const res = await request(app)
        .get(`/api/tasks?workspaceId=${workspaceId}&status=BACKLOG&sortBy=position&sortDir=asc`)
        .expect(200);
      return res.body.tasks
        .map((t: { id: string }) => t.id)
        .filter((id: string) => boardIds.includes(id));
    };

    expect(await readOrder()).toEqual([boardIds[2], boardIds[0], boardIds[1]]);

    // Move B into DONE via the reorder endpoint: completedAt is set and it keeps its place.
    const moved = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'DONE', orderedIds: [boardIds[1]] })
      .expect(200);
    expect(moved.body.tasks[0].status).toBe('DONE');
    expect(moved.body.tasks[0].completedAt).toBeTruthy();

    const done = await request(app)
      .get(`/api/tasks?workspaceId=${workspaceId}&status=DONE`)
      .expect(200);
    expect(done.body.tasks.find((t: { id: string }) => t.id === boardIds[1])).toBeTruthy();

    // Order survives a fresh read (i.e. after refresh/restart).
    expect(await readOrder()).toEqual([boardIds[2], boardIds[0]]);

    // Validation: empty order, duplicates, and unknown ids are rejected clearly.
    const empty = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'BACKLOG', orderedIds: [] })
      .expect(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');

    const duplicate = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'BACKLOG', orderedIds: [boardIds[0], boardIds[0]] })
      .expect(400);
    expect(duplicate.body.error.code).toBe('INVALID_ORDER');

    const unknown = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'BACKLOG', orderedIds: ['missing-task-id'] })
      .expect(404);
    expect(unknown.body.error.code).toBe('TASKS_NOT_FOUND');

    // A recurring card completed by dragging still schedules exactly one next occurrence.
    const recurring = await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Board recurring review',
        status: 'TODO',
        dueDate: addDays(todayStr(), 1),
        recurrence: 'WEEKLY',
      })
      .expect(201);

    const completed = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'DONE', orderedIds: [recurring.body.task.id] })
      .expect(200);
    expect(completed.body.nextOccurrences).toHaveLength(1);
    expect(completed.body.nextOccurrences[0].dueDate).toBe(
      addDays(addDays(todayStr(), 1), 7)
    );

    const repeated = await request(app)
      .post('/api/tasks/reorder')
      .send({ workspaceId, status: 'DONE', orderedIds: [recurring.body.task.id] })
      .expect(200);
    expect(repeated.body.nextOccurrences).toHaveLength(0);
  });

  it('generates deduplicated in-app notifications and honours preferences', async () => {
    await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Notification overdue item',
        dueDate: addDays(todayStr(), -2),
      })
      .expect(201);

    const first = await request(app)
      .get(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);
    const overdueOnes = first.body.notifications.filter(
      (n: { message: string }) => n.message.includes('Notification overdue item')
    );
    expect(overdueOnes).toHaveLength(1);
    expect(overdueOnes[0].type).toBe('OVERDUE');
    expect(first.body.unreadCount).toBeGreaterThanOrEqual(1);

    // Repeated polling must not duplicate notifications
    const second = await request(app)
      .get(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);
    expect(
      second.body.notifications.filter((n: { message: string }) =>
        n.message.includes('Notification overdue item')
      )
    ).toHaveLength(1);

    // Disabling overdue reminders stops new notifications for another overdue task
    await request(app)
      .patch('/api/profile')
      .send({ notifyOverdue: false })
      .expect(200);
    await request(app)
      .post('/api/tasks')
      .send({
        workspaceId,
        title: 'Second overdue without reminders',
        dueDate: addDays(todayStr(), -3),
      })
      .expect(201);
    const third = await request(app)
      .get(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);
    expect(
      third.body.notifications.filter((n: { message: string }) =>
        n.message.includes('Second overdue without reminders')
      )
    ).toHaveLength(0);

    await request(app)
      .patch('/api/profile')
      .send({ notifyOverdue: true })
      .expect(200);

    // Let the feed catch up first so read-all covers every generated reminder
    await request(app)
      .get(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);

    await request(app)
      .post(`/api/notifications/read-all?workspaceId=${workspaceId}`)
      .expect(200);
    const readFeed = await request(app)
      .get(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);
    expect(readFeed.body.unreadCount).toBe(0);

    const cleared = await request(app)
      .delete(`/api/notifications?workspaceId=${workspaceId}`)
      .expect(200);
    expect(cleared.body.deletedCount).toBeGreaterThan(0);
  });
});
