import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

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

    const migrationSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'prisma/migrations/20261201131738_init/migration.sql'
      ),
      'utf-8'
    );
    const statements = migrationSql
      .split(/;\s*\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await prisma.$executeRawUnsafe(`${stmt};`);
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
    expect(res1.body.profile.name).toBeTruthy();
    expect(res1.body.workspaces).toHaveLength(1);
    expect(res1.body.hasSampleData).toBe(false);
    workspaceId = res1.body.activeWorkspaceId;

    const res2 = await request(app).get('/api/bootstrap').expect(200);
    expect(res2.body.workspaces).toHaveLength(1);
    expect(res2.body.activeWorkspaceId).toBe(workspaceId);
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
});
