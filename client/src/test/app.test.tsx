import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Project, Task, UserProfile, Workspace } from '@shared/types';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { CommandPaletteModal } from '@/components/search/CommandPaletteModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { DeskflowProvider, useDeskflow } from '@/context/DeskflowContext';
import { OverviewPage } from '@/pages/OverviewPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { api } from '@/lib/api';

const MOCK_PROFILE: UserProfile = {
  id: 'prof-1',
  name: 'Test User',
  email: 'test@example.com',
  role: 'Engineer',
  avatarColor: '#8B7CFF',
  theme: 'dark',
  accentColor: '#8B7CFF',
  sidebarCollapsed: false,
  dateFormat: 'MMM_D',
  defaultTaskPriority: 'MEDIUM',
  notificationsEnabled: true,
  notifyDueSoon: true,
  notifyOverdue: true,
  onboardingCompleted: true,
  onboardingDismissed: true,
  activeWorkspaceId: 'ws-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const MOCK_WORKSPACE: Workspace = {
  id: 'ws-1',
  name: 'Personal',
  description: '',
  icon: 'layers',
  color: '#8B7CFF',
  defaultTaskView: 'list',
  weekStartsOn: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const MOCK_PROJECT: Project = {
  id: 'proj-1',
  workspaceId: 'ws-1',
  name: 'Deskflow Core',
  description: '',
  color: '#8B7CFF',
  icon: 'rocket',
  status: 'ACTIVE',
  startDate: null,
  targetDate: null,
  isSample: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  taskCount: 1,
  completedTaskCount: 0,
  progress: 0,
};

const MOCK_TASK: Task = {
  id: 'task-1',
  workspaceId: 'ws-1',
  projectId: 'proj-1',
  project: {
    id: 'proj-1',
    name: 'Deskflow Core',
    color: '#8B7CFF',
    icon: 'rocket',
    status: 'ACTIVE',
  },
  title: 'Ship automated tests',
  description: 'Cover UI flows',
  status: 'TODO',
  priority: 'HIGH',
  dueDate: '2026-12-10',
  dueTime: null,
  tags: ['qa'],
  position: 0,
  recurrence: 'NONE',
  seriesId: null,
  archived: false,
  completedAt: null,
  isSample: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  subtasks: [],
};

describe('Deskflow UI component flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(api, 'bootstrap').mockResolvedValue({
      profile: MOCK_PROFILE,
      workspaces: [MOCK_WORKSPACE],
      activeWorkspaceId: 'ws-1',
      hasSampleData: false,
    });
  });

  it('validates and submits TaskFormModal', async () => {
    const user = userEvent.setup();
    const createSpy = vi
      .spyOn(api, 'createTask')
      .mockResolvedValue({ task: MOCK_TASK });
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <TaskFormModal
            open
            onClose={onClose}
            projects={[MOCK_PROJECT]}
          />
        </DeskflowProvider>
      </MemoryRouter>
    );

    // Wait for bootstrap
    await waitFor(() => expect(api.bootstrap).toHaveBeenCalled());

    // Submit empty title -> shows validation error
    await user.click(screen.getByRole('button', { name: 'Create Task' }));
    expect(screen.getByText('Task title is required')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Fill title and submit
    await user.type(
      screen.getByPlaceholderText('e.g., Review architecture proposal'),
      'Write UI tests'
    );
    await user.click(screen.getByRole('button', { name: 'Create Task' }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy.mock.calls[0][0].title).toBe('Write UI tests');
    expect(onClose).toHaveBeenCalled();
  });

  it('collects the user identity on first run instead of using a placeholder', async () => {
    const user = userEvent.setup();
    const emptyProfile: UserProfile = {
      ...MOCK_PROFILE,
      name: '',
      email: '',
      onboardingCompleted: false,
      onboardingDismissed: false,
    };
    vi.spyOn(api, 'bootstrap').mockResolvedValue({
      profile: emptyProfile,
      workspaces: [MOCK_WORKSPACE],
      activeWorkspaceId: 'ws-1',
      hasSampleData: false,
    });
    const updateSpy = vi
      .spyOn(api, 'updateProfile')
      .mockImplementation(async (patch) => ({ profile: { ...emptyProfile, ...patch } }));

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <OnboardingModal />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByLabelText('Your name')).toBeInTheDocument());
    expect(screen.queryByText(/Alex Morgan/)).not.toBeInTheDocument();

    // Name is required before continuing.
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Please enter your name')).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Your name'), 'Sam Rivera');
    await user.type(screen.getByLabelText(/Email/), 'sam@example.com');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith({
        name: 'Sam Rivera',
        email: 'sam@example.com',
      })
    );
    expect(await screen.findByText('Explore with Sample Data')).toBeInTheDocument();
  });

  it('applies the preferred default priority and submits a recurrence rule', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'bootstrap').mockResolvedValue({
      profile: { ...MOCK_PROFILE, defaultTaskPriority: 'URGENT' },
      workspaces: [MOCK_WORKSPACE],
      activeWorkspaceId: 'ws-1',
      hasSampleData: false,
    });
    const createSpy = vi
      .spyOn(api, 'createTask')
      .mockResolvedValue({ task: MOCK_TASK });

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <TaskFormModal open onClose={vi.fn()} projects={[MOCK_PROJECT]} />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(screen.getByLabelText('Priority')).toHaveValue('URGENT')
    );

    await user.type(screen.getByLabelText('Title *'), 'Weekly status');
    fireEvent.change(screen.getByLabelText('Due date'), {
      target: { value: '2026-12-10' },
    });
    await waitFor(() => expect(screen.getByLabelText('Repeat')).toBeEnabled());
    await user.selectOptions(screen.getByLabelText('Repeat'), 'WEEKLY');
    await user.click(screen.getByRole('button', { name: 'Create Task' }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      priority: 'URGENT',
      recurrence: 'WEEKLY',
      dueDate: '2026-12-10',
    });
  });

  it('lists unread notifications and marks them all read', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getNotifications').mockResolvedValue({
      notifications: [
        {
          id: 'notif-1',
          workspaceId: 'ws-1',
          type: 'OVERDUE',
          title: 'Task overdue',
          message: 'Ship automated tests · 2026-11-30',
          entityType: 'TASK',
          entityId: 'task-1',
          read: false,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      unreadCount: 1,
    });
    const markAllSpy = vi
      .spyOn(api, 'markAllNotificationsRead')
      .mockResolvedValue({ updatedCount: 1 });

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <NotificationPanel />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /1 unread/ })).toBeInTheDocument()
    );
    await user.click(screen.getByRole('button', { name: /1 unread/ }));

    expect(await screen.findByText('Ship automated tests · 2026-11-30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(markAllSpy).toHaveBeenCalledWith('ws-1'));
  });

  it('renders KanbanBoard columns and moves tasks with a persisted column order', async () => {
    const user = userEvent.setup();
    const onReorderTasks = vi.fn().mockResolvedValue(undefined);
    const inProgressTask: Task = {
      ...MOCK_TASK,
      id: 'task-2',
      title: 'Write API tests',
      status: 'IN_PROGRESS',
      position: 0,
    };

    render(
      <KanbanBoard
        tasks={[MOCK_TASK, inProgressTask]}
        onReorderTasks={onReorderTasks}
        onAddTaskInColumn={vi.fn()}
        onEditTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Todo' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'In Progress' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument();
    expect(screen.getByText('Ship automated tests')).toBeInTheDocument();

    const moveSelect = screen.getByLabelText('Move Ship automated tests to column');
    await user.selectOptions(moveSelect, 'IN_PROGRESS');
    expect(onReorderTasks).toHaveBeenCalledWith('task-1', 'IN_PROGRESS', [
      'task-2',
      'task-1',
    ]);
  });

  it('previews a backup import and merges it without replacing data', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'updateProfile').mockResolvedValue({ profile: MOCK_PROFILE });
    const previewSpy = vi.spyOn(api, 'previewImport').mockResolvedValue({
      mode: 'merge',
      replacesExisting: false,
      wouldImport: { projects: 1, noteFolders: 0, tasks: 2, notes: 0, events: 0 },
      skipped: { projects: 0, noteFolders: 0, tasks: 1, notes: 0, events: 0 },
      unlinkedReferences: 0,
      warnings: ['1 item(s) already exist in this workspace and will be skipped.'],
    });
    const importSpy = vi.spyOn(api, 'importData').mockResolvedValue({
      imported: true,
      mode: 'merge',
      counts: { projects: 1, noteFolders: 0, tasks: 2, notes: 0, events: 0 },
      skipped: { projects: 0, noteFolders: 0, tasks: 1, notes: 0, events: 0 },
      unlinkedReferences: 0,
    });

    render(
      <MemoryRouter initialEntries={['/settings?tab=data']}>
        <DeskflowProvider>
          <SettingsPage />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Export CSV')).toBeInTheDocument());

    const backup = {
      version: 1,
      exportedAt: '2026-12-01T00:00:00.000Z',
      app: 'deskflow',
      profile: {
        name: 'Test User',
        email: '',
        role: 'Owner',
        avatarColor: '#8B7CFF',
        theme: 'dark',
        accentColor: '#8B7CFF',
        sidebarCollapsed: false,
      },
      workspace: {
        name: 'Workspace',
        description: '',
        icon: 'layers',
        color: '#8B7CFF',
        defaultTaskView: 'list',
        weekStartsOn: 1,
      },
      projects: [],
      tasks: [],
      noteFolders: [],
      notes: [],
      events: [],
    };
    const file = new File([JSON.stringify(backup)], 'backup.json', {
      type: 'application/json',
    });
    fireEvent.change(screen.getByLabelText('Import JSON Backup'), {
      target: { files: [file] },
    });

    await waitFor(() => expect(previewSpy).toHaveBeenCalledWith('ws-1', expect.any(Object), 'merge'));
    expect(await screen.findByText('Will add')).toBeInTheDocument();
    expect(screen.getByText(/1 existing item\(s\) will be skipped/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Merge/ })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await user.click(screen.getByRole('button', { name: 'Merge Backup' }));
    await waitFor(() =>
      expect(importSpy).toHaveBeenCalledWith('ws-1', expect.any(Object), 'merge')
    );
  });

  it('switches themes and rejects invalid backup JSON in SettingsPage', async () => {
    const user = userEvent.setup();
    const updateProfileSpy = vi
      .spyOn(api, 'updateProfile')
      .mockResolvedValue({
        profile: { ...MOCK_PROFILE, theme: 'light' },
      });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <DeskflowProvider>
          <SettingsPage />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Theme Mode')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Light' }));
    await waitFor(() =>
      expect(updateProfileSpy).toHaveBeenCalledWith({ theme: 'light' })
    );

    // Switch to Data & Backup tab and upload invalid JSON
    await user.click(screen.getByRole('button', { name: 'Data & Backup' }));
    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const badFile = new File(['{"app":"wrong"}'], 'bad-backup.json', {
      type: 'application/json',
    });
    await user.upload(fileInput, badFile);

    await waitFor(() =>
      expect(screen.getByText(/Invalid backup format/i)).toBeInTheDocument()
    );
  });

  it('renders OverviewPage statistics from API data', async () => {
    vi.spyOn(api, 'getDashboard').mockResolvedValue({
      stats: {
        totalTasks: 7,
        completedTasks: 4,
        pendingTasks: 3,
        overdueTasks: 1,
        activeProjects: 2,
        completionRate: 57,
      },
      todayTasks: [MOCK_TASK],
      upcomingDeadlines: [MOCK_TASK],
      projectProgress: [MOCK_PROJECT],
      recentNotes: [],
      weekOverview: {
        completedThisWeek: 0,
        createdThisWeek: 0,
        dueThisWeek: 0,
        activeStreakDays: 0,
      },
      recentActivity: [],
      hasSampleData: false,
    });
    vi.spyOn(api, 'getProjects').mockResolvedValue({ projects: [MOCK_PROJECT] });

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <OverviewPage />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(screen.getByText('Total Tasks')).toBeInTheDocument()
    );
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('57% overall completion · 1 scheduled for today · 1 overdue')).toBeInTheDocument();
    expect(screen.getAllByText('Ship automated tests').length).toBeGreaterThanOrEqual(1);
  });

  it('searches across entities inside CommandPaletteModal', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'search').mockResolvedValue({
      query: 'Ship',
      tasks: [MOCK_TASK],
      projects: [],
      notes: [],
      events: [],
    });

    function PaletteTrigger() {
      const { setCommandPaletteOpen } = useDeskflow();
      return (
        <>
          <button type="button" onClick={() => setCommandPaletteOpen(true)}>
            Open Search
          </button>
          <CommandPaletteModal />
        </>
      );
    }

    render(
      <MemoryRouter>
        <DeskflowProvider>
          <PaletteTrigger />
        </DeskflowProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(api.bootstrap).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Open Search' }));

    const input = screen.getByPlaceholderText(
      /Search tasks, projects, notes, events/i
    );
    await user.type(input, 'Ship');

    await waitFor(() => expect(api.search).toHaveBeenCalledWith('ws-1', 'Ship'));
    expect(await screen.findByText('Ship automated tests')).toBeInTheDocument();
  });
});
