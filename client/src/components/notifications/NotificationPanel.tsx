import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Bell, BellOff, CheckCheck, Clock, Trash2 } from 'lucide-react';
import type { AppNotification } from '@shared/types';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function NotificationPanel() {
  const { activeWorkspaceId, profile, dataVersion, notify } = useDeskflow();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId || !profile?.notificationsEnabled) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const feed = await api.getNotifications(activeWorkspaceId);
      setItems(feed.notifications);
      setUnreadCount(feed.unreadCount);
    } catch {
      // Notifications are non-critical; keep the last successful state.
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, profile?.notificationsEnabled]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  // Refresh periodically so deadline reminders stay current without a full reload
  useEffect(() => {
    const timer = window.setInterval(() => void load(), 120000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleOpen = async () => {
    const next = !open;
    setOpen(next);
    if (next) await load();
  };

  const markRead = async (item: AppNotification) => {
    if (!item.read) {
      try {
        await api.markNotificationRead(item.id, activeWorkspaceId);
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        notify('error', 'Could not mark notification as read');
      }
    }
    if (item.entityType === 'TASK') navigate('/tasks');
    else navigate('/calendar');
    setOpen(false);
  };

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead(activeWorkspaceId);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      notify('error', 'Could not mark all notifications as read');
    }
  };

  const clearAll = async () => {
    try {
      await api.clearNotifications(activeWorkspaceId);
      setItems([]);
      setUnreadCount(0);
    } catch {
      notify('error', 'Could not clear notifications');
    }
  };

  const disabled = !profile?.notificationsEnabled;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => void handleOpen()}
        aria-label={
          disabled
            ? 'Notifications are disabled'
            : `Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        title={disabled ? 'Notifications are off' : 'Notifications'}
        className="relative p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-hover border border-transparent hover:border-border transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-semibold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full mt-2 w-[320px] sm:w-[380px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-elevated border border-border-strong shadow-df-lg overflow-hidden"
        >
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
            <div>
              <h3 className="text-xs font-semibold text-text-primary">Notifications</h3>
              <p className="text-[11px] text-text-muted">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
                className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Mark all as read"
                title="Mark all as read"
              >
                <CheckCheck className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void clearAll()}
                disabled={items.length === 0}
                className="p-1.5 rounded-md text-text-secondary hover:text-rose-400 hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Clear all notifications"
                title="Clear all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            {disabled ? (
              <div className="px-4 py-8 text-center">
                <BellOff className="w-6 h-6 text-text-muted mx-auto mb-2" />
                <p className="text-xs text-text-primary font-medium">
                  Notifications are turned off
                </p>
                <p className="text-[11px] text-text-muted mt-1">
                  Enable deadline reminders in Settings to see them here.
                </p>
              </div>
            ) : loading && items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-text-muted">Checking…</p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="w-6 h-6 text-text-muted mx-auto mb-2" />
                <p className="text-xs text-text-primary font-medium">No notifications</p>
                <p className="text-[11px] text-text-muted mt-1">
                  Overdue tasks and deadlines due within two days show up here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const Icon = item.type === 'OVERDUE' ? AlertCircle : Clock;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void markRead(item)}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 border-b border-border/60 last:border-0 transition-colors hover:bg-hover ${
                      item.read ? 'opacity-70' : ''
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                        item.type === 'OVERDUE'
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-text-primary truncate">
                          {item.title}
                        </span>
                        {!item.read && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                            aria-label="Unread"
                          />
                        )}
                      </span>
                      <span className="block text-[11px] text-text-secondary truncate mt-0.5">
                        {item.message}
                      </span>
                      <span className="block text-[10px] text-text-muted mt-0.5">
                        {timeAgo(item.createdAt)}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
