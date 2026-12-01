import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  Kanban,
  LayoutDashboard,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { useDeskflow } from '@/context/DeskflowContext';
import { ProjectIcon } from '@/components/ui/ProjectIcon';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/notes', label: 'Notes', icon: FileText },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const {
    profile,
    workspaces,
    activeWorkspace,
    switchWorkspace,
    updateProfile,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    notify,
  } = useDeskflow();

  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const collapsed = profile?.sidebarCollapsed ?? false;
  const displayName = profile?.name?.trim() || 'Your profile';

  const toggleCollapsed = async () => {
    if (!profile) return;
    try {
      await updateProfile({ sidebarCollapsed: !collapsed });
    } catch {
      notify('error', 'Could not update sidebar preference');
    }
  };

  const renderContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-sidebar border-r border-border select-none">
        {/* Brand + Collapse */}
        <div
          className={`flex items-center h-14 px-3 border-b border-border ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          {!isCompact && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-accent-soft border border-accent/30 flex items-center justify-center shrink-0">
                <span className="w-2.5 h-2.5 rounded-sm bg-accent" />
              </div>
              <div className="min-w-0">
                <span className="text-sm font-semibold tracking-tight text-text-primary block leading-none">
                  Deskflow
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5 truncate">
                  Everything in flow
                </span>
              </div>
            </div>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover transition-colors"
            >
              {isCompact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Workspace Selector */}
        <div className="p-2.5 border-b border-border relative">
          <button
            type="button"
            onClick={() => setWsMenuOpen((o) => !o)}
            title={activeWorkspace?.name ?? 'Select workspace'}
            className={`w-full flex items-center gap-2.5 p-2 rounded-lg bg-surface hover:bg-hover border border-border transition-colors ${
              isCompact ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: activeWorkspace?.color ?? '#8B7CFF' }}
              >
                <ProjectIcon
                  name={activeWorkspace?.icon ?? 'layers'}
                  className="w-3.5 h-3.5"
                />
              </div>
              {!isCompact && (
                <span className="text-xs font-medium text-text-primary truncate">
                  {activeWorkspace?.name ?? 'Workspace'}
                </span>
              )}
            </div>
            {!isCompact && (
              <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" />
            )}
          </button>

          {wsMenuOpen && (
            <div
              className="absolute left-2.5 right-2.5 top-full mt-1 z-30 bg-elevated border border-border-strong rounded-lg shadow-df-md py-1 min-w-[190px]"
              onMouseLeave={() => setWsMenuOpen(false)}
            >
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                Workspaces
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={async () => {
                    setWsMenuOpen(false);
                    if (ws.id !== activeWorkspace?.id) {
                      await switchWorkspace(ws.id);
                      notify('info', `Switched to ${ws.name}`);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs text-text-primary hover:bg-hover transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: ws.color }}
                    />
                    <span className="truncate">{ws.name}</span>
                  </span>
                  {ws.id === activeWorkspace?.id && (
                    <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                  )}
                </button>
              ))}
              <div className="border-t border-border mt-1 pt-1">
                <NavLink
                  to="/settings?tab=workspace"
                  onClick={() => {
                    setWsMenuOpen(false);
                    setMobileSidebarOpen(false);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-text-secondary hover:text-text-primary hover:bg-hover"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Manage workspaces
                </NavLink>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2.5 space-y-0.5" aria-label="Main">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => {
                if (isMobile) setMobileSidebarOpen(false);
              }}
              title={isCompact ? label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  isCompact ? 'justify-center' : ''
                } ${
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-hover'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!isCompact && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* User Profile Footer */}
        <div className="p-2.5 border-t border-border">
          <NavLink
            to="/settings?tab=account"
            onClick={() => {
              if (isMobile) setMobileSidebarOpen(false);
            }}
            title={displayName}
            className={`flex items-center gap-2.5 p-2 rounded-lg hover:bg-hover transition-colors ${
              isCompact ? 'justify-center' : ''
            }`}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: profile?.avatarColor ?? '#8B7CFF' }}
            >
              {(profile?.name?.trim() || '?').slice(0, 1).toUpperCase()}
            </div>
            {!isCompact && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-primary truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-text-muted truncate">
                  {profile?.role ?? 'Workspace Owner'}
                </p>
              </div>
            )}
          </NavLink>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
