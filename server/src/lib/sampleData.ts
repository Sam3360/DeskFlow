import type { PrismaClient } from '@prisma/client';
import { addDays, todayStr } from '../../../shared/dates.js';
import { logActivity } from './activity.js';

function doc(nodes: Record<string, unknown>[]) {
  return JSON.stringify({ type: 'doc', content: nodes });
}

function heading(level: number, text: string) {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}

function paragraph(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function bulletList(items: string[]) {
  return {
    type: 'bulletList',
    content: items.map((t) => ({
      type: 'listItem',
      content: [paragraph(t)],
    })),
  };
}

function taskList(items: Array<{ text: string; checked: boolean }>) {
  return {
    type: 'taskList',
    content: items.map((item) => ({
      type: 'taskItem',
      attrs: { checked: item.checked },
      content: [paragraph(item.text)],
    })),
  };
}

function codeBlock(code: string) {
  return {
    type: 'codeBlock',
    attrs: { language: 'typescript' },
    content: [{ type: 'text', text: code }],
  };
}

export async function seedSampleData(client: PrismaClient, workspaceId: string) {
  // Prevent inserting duplicate sample data if any sample records already exist
  const existingCount = await client.project.count({
    where: { workspaceId, isSample: true },
  });
  const existingTaskCount = await client.task.count({
    where: { workspaceId, isSample: true },
  });
  if (existingCount > 0 || existingTaskCount > 0) {
    return { inserted: false };
  }

  const today = todayStr();
  const now = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    return d;
  };

  // Sample Projects
  const pLaunch = await client.project.create({
    data: {
      workspaceId,
      name: 'Product Launch v2.0',
      description: 'Coordinate design polish, release checklist, and launch communications.',
      color: '#8B7CFF',
      icon: 'rocket',
      status: 'ACTIVE',
      startDate: addDays(today, -14),
      targetDate: addDays(today, 12),
      isSample: true,
    },
  });

  const pClient = await client.project.create({
    data: {
      workspaceId,
      name: 'Client Portal Redesign',
      description: 'Modernize client dashboard, onboarding flow, and billing exports.',
      color: '#22C55E',
      icon: 'palette',
      status: 'ACTIVE',
      startDate: addDays(today, -10),
      targetDate: addDays(today, 21),
      isSample: true,
    },
  });

  const pLearning = await client.project.create({
    data: {
      workspaceId,
      name: 'Systems Architecture Study',
      description: 'Weekly reading notes, distributed cache patterns, and benchmarks.',
      color: '#38BDF8',
      icon: 'book-open',
      status: 'ACTIVE',
      startDate: addDays(today, -20),
      targetDate: addDays(today, 30),
      isSample: true,
    },
  });

  // Sample Tasks
  const sampleTasks = [
    {
      projectId: pLaunch.id,
      title: 'Finalize onboarding walkthrough copy',
      description: 'Review first-run checklist wording and verify keyboard shortcuts match UI.',
      status: 'DONE',
      priority: 'HIGH',
      dueDate: addDays(today, -2),
      dueTime: '11:00',
      tags: ['copy', 'ux'],
      position: 0,
      completedAt: daysAgo(2),
      createdAt: daysAgo(5),
      subtasks: [
        { title: 'Draft welcome screen copy', completed: true },
        { title: 'Verify shortcut labels', completed: true },
      ],
    },
    {
      projectId: pLaunch.id,
      title: 'Audit API error responses & status codes',
      description: 'Ensure all validation failures return structured JSON payloads.',
      status: 'DONE',
      priority: 'URGENT',
      dueDate: addDays(today, -1),
      dueTime: '16:00',
      tags: ['backend', 'api'],
      position: 1,
      completedAt: daysAgo(1),
      createdAt: daysAgo(4),
      subtasks: [],
    },
    {
      projectId: pLaunch.id,
      title: 'Publish release changelog & migration guide',
      description: 'Summarize breaking changes and new keyboard navigation capabilities.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      dueDate: today,
      dueTime: '17:30',
      tags: ['docs', 'release'],
      position: 0,
      completedAt: null,
      createdAt: daysAgo(3),
      subtasks: [
        { title: 'Collect merged PR highlights', completed: true },
        { title: 'Write upgrade steps', completed: false },
      ],
    },
    {
      projectId: pLaunch.id,
      title: 'Verify mobile drawer breakpoints at 375px',
      description: 'Check sidebar animation, touch drag targets, and modal overflow.',
      status: 'TODO',
      priority: 'MEDIUM',
      dueDate: addDays(today, 2),
      dueTime: '14:00',
      tags: ['responsive', 'qa'],
      position: 0,
      completedAt: null,
      createdAt: daysAgo(2),
      subtasks: [],
    },
    {
      projectId: pClient.id,
      title: 'Submit signed security questionnaire',
      description: 'Overdue compliance form requested by client legal team.',
      status: 'TODO',
      priority: 'URGENT',
      dueDate: addDays(today, -1),
      dueTime: '10:00',
      tags: ['client', 'compliance'],
      position: 1,
      completedAt: null,
      createdAt: daysAgo(6),
      subtasks: [
        { title: 'Confirm encryption-at-rest section', completed: true },
        { title: 'Export signed PDF', completed: false },
      ],
    },
    {
      projectId: pClient.id,
      title: 'Design invoice CSV export layout',
      description: 'Include line-item tax breakdown and ISO date formatting.',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      dueDate: today,
      dueTime: '15:00',
      tags: ['design', 'billing'],
      position: 1,
      completedAt: null,
      createdAt: daysAgo(3),
      subtasks: [],
    },
    {
      projectId: pClient.id,
      title: 'Prepare sprint demo deck',
      description: 'Highlight completed milestones and next week deliverables.',
      status: 'BACKLOG',
      priority: 'LOW',
      dueDate: addDays(today, 5),
      dueTime: null,
      tags: ['presentation'],
      position: 0,
      completedAt: null,
      createdAt: daysAgo(1),
      subtasks: [],
    },
    {
      projectId: pLearning.id,
      title: 'Read chapter 4 on write-ahead logging',
      description: 'Summarize crash recovery guarantees and checkpoint intervals.',
      status: 'DONE',
      priority: 'MEDIUM',
      dueDate: addDays(today, -3),
      dueTime: null,
      tags: ['reading', 'databases'],
      position: 2,
      completedAt: daysAgo(3),
      createdAt: daysAgo(7),
      subtasks: [],
    },
    {
      projectId: pLearning.id,
      title: 'Benchmark SQLite WAL mode concurrency',
      description: 'Measure read/write latency under simulated parallel requests.',
      status: 'BACKLOG',
      priority: 'LOW',
      dueDate: addDays(today, 7),
      dueTime: null,
      tags: ['sqlite', 'performance'],
      position: 1,
      completedAt: null,
      createdAt: daysAgo(1),
      subtasks: [],
    },
  ];

  for (const t of sampleTasks) {
    await client.task.create({
      data: {
        workspaceId,
        projectId: t.projectId,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        tags: JSON.stringify(t.tags),
        position: t.position,
        completedAt: t.completedAt,
        isSample: true,
        createdAt: t.createdAt,
        subtasks: {
          create: t.subtasks.map((s, idx) => ({
            title: s.title,
            completed: s.completed,
            position: idx,
          })),
        },
      },
    });
  }

  // Sample Note Folders
  const folderSpecs = await client.noteFolder.create({
    data: { workspaceId, name: 'Product Specs', color: '#8B7CFF' },
  });
  const folderMeetings = await client.noteFolder.create({
    data: { workspaceId, name: 'Meeting Notes', color: '#22C55E' },
  });

  // Sample Notes
  const n1 = await client.note.create({
    data: {
      workspaceId,
      folderId: folderSpecs.id,
      projectId: pLaunch.id,
      title: 'Launch Readiness Checklist',
      content: doc([
        heading(2, 'Release Gate Criteria'),
        paragraph('All core workflows must pass end-to-end validation before tagging v2.0.'),
        taskList([
          { text: 'Verify database migrations on clean SQLite instance', checked: true },
          { text: 'Confirm keyboard shortcuts (Ctrl+K, Esc) across all views', checked: true },
          { text: 'Run full automated test suite and production build', checked: false },
        ]),
        heading(3, 'Environment Sanity Check'),
        codeBlock('NODE_ENV=production\nPORT=3001\nDATABASE_URL="file:./deskflow.db"'),
      ]),
      plainText:
        'Release Gate Criteria All core workflows must pass end-to-end validation before tagging v2.0. Verify database migrations Confirm keyboard shortcuts Run full automated test suite',
      tags: JSON.stringify(['launch', 'checklist']),
      pinned: true,
      archived: false,
      isSample: true,
    },
  });

  await client.note.create({
    data: {
      workspaceId,
      folderId: folderMeetings.id,
      projectId: pClient.id,
      title: 'Client Portal Weekly Sync',
      content: doc([
        heading(2, 'Key Decisions'),
        bulletList([
          'Keep CSV export columns aligned with accounting software defaults.',
          'Deliver security questionnaire sign-off before Friday sprint demo.',
          'Prioritize mobile responsiveness on invoice detail drawer.',
        ]),
        paragraph('Next sync scheduled for Thursday morning at 10:00 AM.'),
      ]),
      plainText:
        'Key Decisions Keep CSV export columns aligned Deliver security questionnaire sign-off Prioritize mobile responsiveness Next sync scheduled for Thursday morning',
      tags: JSON.stringify(['meeting', 'client']),
      pinned: false,
      archived: false,
      isSample: true,
    },
  });

  // Sample Calendar Events
  await client.calendarEvent.createMany({
    data: [
      {
        workspaceId,
        projectId: pLaunch.id,
        title: 'Release Go / No-Go Review',
        description: 'Final review of test results and release notes.',
        date: today,
        startTime: '14:00',
        endTime: '15:00',
        allDay: false,
        color: '#8B7CFF',
        location: 'Studio Call',
        isSample: true,
      },
      {
        workspaceId,
        projectId: pClient.id,
        title: 'Client Design Walkthrough',
        description: 'Present updated dashboard & CSV export prototype.',
        date: addDays(today, 1),
        startTime: '10:30',
        endTime: '11:30',
        allDay: false,
        color: '#22C55E',
        location: 'Google Meet',
        isSample: true,
      },
      {
        workspaceId,
        projectId: pLearning.id,
        title: 'Architecture Deep-Dive Block',
        description: 'Focus session for SQLite WAL benchmarking.',
        date: addDays(today, 3),
        startTime: '09:00',
        endTime: '11:00',
        allDay: false,
        color: '#38BDF8',
        location: 'Home Office',
        isSample: true,
      },
    ],
  });

  await logActivity(client, {
    workspaceId,
    entityType: 'WORKSPACE',
    entityId: workspaceId,
    action: 'CREATED',
    title: 'Loaded sample workspace data',
    metadata: { sample: true, noteId: n1.id },
  });

  return { inserted: true };
}

export async function clearSampleData(client: PrismaClient, workspaceId: string) {
  await client.$transaction(async (tx) => {
    await tx.task.deleteMany({ where: { workspaceId, isSample: true } });
    await tx.note.deleteMany({ where: { workspaceId, isSample: true } });
    await tx.calendarEvent.deleteMany({ where: { workspaceId, isSample: true } });
    await tx.project.deleteMany({ where: { workspaceId, isSample: true } });
    // Remove empty sample folders if they have no user notes remaining
    const folders = await tx.noteFolder.findMany({
      where: { workspaceId },
      include: { _count: { select: { notes: true } } },
    });
    for (const f of folders) {
      if (
        f._count.notes === 0 &&
        (f.name === 'Product Specs' || f.name === 'Meeting Notes')
      ) {
        await tx.noteFolder.delete({ where: { id: f.id } });
      }
    }
  });
}
