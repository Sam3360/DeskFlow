import { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import type { Project } from '@shared/types';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { ProjectFormModal } from '@/components/projects/ProjectFormModal';
import { CommandPaletteModal } from '@/components/search/CommandPaletteModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { Button } from '@/components/ui/Button';
import { PageSkeleton } from '@/components/ui/Skeleton';

export function AppShell() {
  const {
    loading,
    error,
    activeWorkspaceId,
    dataVersion,
    refreshBootstrap,
    setCommandPaletteOpen,
    quickTaskModal,
    closeQuickTask,
    quickProjectOpen,
    setQuickProjectOpen,
  } = useDeskflow();

  const [projects, setProjects] = useState<Project[]>([]);

  const loadProjects = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await api.getProjects(activeWorkspaceId);
      setProjects(res.projects);
    } catch {
      // handled in page-level fetches
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects, dataVersion]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen]);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent/30 flex items-center justify-center animate-pulse">
            <span className="w-3 h-3 rounded-sm bg-accent" />
          </div>
          <p className="text-xs text-text-secondary">Loading Deskflow...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-xl bg-surface border border-border p-6 text-center space-y-3">
          <h2 className="text-base font-semibold text-text-primary">
            Unable to connect to Deskflow API
          </h2>
          <p className="text-xs text-text-secondary">{error}</p>
          <Button variant="primary" size="sm" onClick={() => void refreshBootstrap()}>
            Retry Connection
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-text-primary flex">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopBar />
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <CommandPaletteModal />
      <OnboardingModal />

      <TaskFormModal
        open={quickTaskModal.open}
        onClose={closeQuickTask}
        projects={projects}
        defaultStatus={quickTaskModal.defaults?.status}
        defaultProjectId={quickTaskModal.defaults?.projectId}
        defaultDueDate={quickTaskModal.defaults?.dueDate}
      />

      <ProjectFormModal
        open={quickProjectOpen}
        onClose={() => setQuickProjectOpen(false)}
      />
    </div>
  );
}
