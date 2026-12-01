import { useLocation } from 'react-router-dom';
import { Menu, Moon, Plus, Search, Sun } from 'lucide-react';
import { useDeskflow } from '@/context/DeskflowContext';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import { Button } from '@/components/ui/Button';

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: '/tasks', title: 'My Tasks' },
  { prefix: '/projects', title: 'Projects' },
  { prefix: '/board', title: 'Kanban Board' },
  { prefix: '/calendar', title: 'Calendar' },
  { prefix: '/notes', title: 'Notes' },
  { prefix: '/analytics', title: 'Analytics' },
  { prefix: '/settings', title: 'Settings' },
  { prefix: '/', title: 'Overview' },
];

export function TopBar() {
  const location = useLocation();
  const {
    profile,
    updateProfile,
    setMobileSidebarOpen,
    setCommandPaletteOpen,
    openQuickTask,
    notify,
  } = useDeskflow();

  const currentRoute =
    ROUTE_TITLES.find((r) =>
      r.prefix === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(r.prefix)
    ) ?? ROUTE_TITLES[ROUTE_TITLES.length - 1];

  const isDark =
    profile?.theme === 'dark' ||
    (profile?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = async () => {
    try {
      await updateProfile({ theme: isDark ? 'light' : 'dark' });
    } catch {
      notify('error', 'Failed to switch theme');
    }
  };

  return (
    <header className="h-14 shrink-0 border-b border-border bg-sidebar/80 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label="Open navigation menu"
          className="md:hidden p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-hover"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-sm sm:text-base font-semibold text-text-primary truncate">
          {currentRoute.title}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex items-center gap-2 h-8 px-2.5 sm:px-3 rounded-lg bg-surface hover:bg-hover border border-border text-xs text-text-secondary transition-colors sm:w-56 justify-between"
          aria-label="Open global search and command palette"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-text-muted shrink-0" />
            <span className="hidden sm:inline truncate">Search or jump to...</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-elevated border border-border text-text-muted">
            Ctrl+K
          </kbd>
        </button>

        <NotificationPanel />

        <Button
          variant="primary"
          size="sm"
          onClick={() => openQuickTask()}
          className="shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Task</span>
        </Button>

        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-hover border border-transparent hover:border-border transition-colors"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
