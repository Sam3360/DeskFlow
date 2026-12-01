import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Project, Task, UserProfile, Workspace } from '@shared/types';
import { KanbanBoard } from '@/components/board/KanbanBoard';
import { CommandPaletteModal } from '@/components/search/CommandPaletteModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { DeskflowProvider, useDeskflow } from '@/context/DeskflowContext';
import { OverviewPage } from '@/pages/OverviewPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { api } from '@/lib/api';

const MOCK_PROFILE: UserProfile = {
  id: 'prof-1',
  name: 'Alex Morgan',
  email: 'alex@deskflow.local',
  role: 'Engineer',
  avatarColor: '#8B7CFF',
  theme: 'dark',
  accentColor: '#8B7CFF',
  sidebarCollapsed: false,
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

  it('renders KanbanBoard columns and moves tasks via keyboard-accessible selector', async () => {
    const user = userEvent.setup();
    const onMoveTask = vi.fn().mockResolvedValue(undefined);

    render(
      <KanbanBoard
        tasks={[MOCK_TASK]}
        onMoveTask={onMoveTask}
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
    expect(onMoveTask).toHaveBeenCalledWith('task-1', 'IN_PROGRESS');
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
