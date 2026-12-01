import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { TaskStatus, ThemePreference, UserProfile, Workspace } from '@shared/types';
import { setDateFormatPreference } from '@shared/dates';
import { api } from '@/lib/api';
import { ToastContainer, type ToastItem } from '@/components/ui/ToastContainer';

interface QuickTaskOptions {
  status?: TaskStatus;
  projectId?: string | null;
  dueDate?: string | null;
}

interface DeskflowContextValue {
  loading: boolean;
  error: string | null;
  profile: UserProfile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  activeWorkspaceId: string;
  hasSampleData: boolean;
  dataVersion: number;
  bumpDataVersion: () => void;
  refreshBootstrap: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  notify: (type: ToastItem['type'], message: string) => void;
  // Global UI controls
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickTaskModal: { open: boolean; defaults?: QuickTaskOptions };
  openQuickTask: (defaults?: QuickTaskOptions) => void;
  closeQuickTask: () => void;
  quickProjectOpen: boolean;
  setQuickProjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DeskflowContext = createContext<DeskflowContextValue | null>(null);

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(139, 124, 255, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyThemeAndAccent(theme: ThemePreference, accentHex: string) {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    Boolean(window.matchMedia('(prefers-color-scheme: dark)')?.matches);
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);

  root.classList.toggle('dark', isDark);
  root.style.setProperty('--df-accent', accentHex);
  root.style.setProperty('--df-accent-hover', accentHex);
  root.style.setProperty('--df-accent-soft', hexToRgba(accentHex, 0.14));
}

export function DeskflowProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('');
  const [hasSampleData, setHasSampleData] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [quickTaskModal, setQuickTaskModal] = useState<{
    open: boolean;
    defaults?: QuickTaskOptions;
  }>({ open: false });
  const [quickProjectOpen, setQuickProjectOpen] = useState(false);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      setError(null);
      const data = await api.bootstrap();
      setProfile(data.profile);
      setWorkspaces(data.workspaces);
      setActiveWorkspaceId(data.activeWorkspaceId);
      setHasSampleData(data.hasSampleData);
      applyThemeAndAccent(data.profile.theme, data.profile.accentColor);
      setDateFormatPreference(data.profile.dateFormat);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to connect to Deskflow server'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  // Listen to OS color scheme changes when theme === 'system'
  useEffect(() => {
    if (!profile || profile.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeAndAccent('system', profile.accentColor);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [profile]);

  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    const { profile: updated } = await api.updateProfile(patch);
    setProfile(updated);
    applyThemeAndAccent(updated.theme, updated.accentColor);
    setDateFormatPreference(updated.dateFormat);
    return updated;
  }, []);

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      await updateProfile({ activeWorkspaceId: workspaceId });
      setActiveWorkspaceId(workspaceId);
      await refreshBootstrap();
      bumpDataVersion();
    },
    [updateProfile, refreshBootstrap, bumpDataVersion]
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const openQuickTask = useCallback((defaults?: QuickTaskOptions) => {
    setQuickTaskModal({ open: true, defaults });
  }, []);

  const closeQuickTask = useCallback(() => {
    setQuickTaskModal({ open: false });
  }, []);

  const value: DeskflowContextValue = {
    loading,
    error,
    profile,
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    hasSampleData,
    dataVersion,
    bumpDataVersion,
    refreshBootstrap,
    updateProfile,
    switchWorkspace,
    notify,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
    quickTaskModal,
    openQuickTask,
    closeQuickTask,
    quickProjectOpen,
    setQuickProjectOpen,
  };

  return (
    <DeskflowContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </DeskflowContext.Provider>
  );
}

export function useDeskflow() {
  const ctx = useContext(DeskflowContext);
  if (!ctx) {
    throw new Error('useDeskflow must be used within DeskflowProvider');
  }
  return ctx;
}
