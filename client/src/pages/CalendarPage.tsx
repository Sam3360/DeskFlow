import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
} from 'lucide-react';
import {
  addDays,
  addMonths,
  formatTime12h,
  getMonthCalendarGrid,
  getWeekDates,
  isOverdue,
  parseLocalDate,
  todayStr,
} from '@shared/dates';
import type { CalendarEvent, Project, Task } from '@shared/types';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';
import { EventFormModal } from '@/components/calendar/EventFormModal';
import { TaskFormModal } from '@/components/tasks/TaskFormModal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageSkeleton } from '@/components/ui/Skeleton';

type CalendarView = 'month' | 'week' | 'day';

export function CalendarPage() {
  const { activeWorkspace, activeWorkspaceId, dataVersion, notify } = useDeskflow();
  const weekStartsOn = activeWorkspace?.weekStartsOn ?? 1;

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState(todayStr());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [defaultEventDate, setDefaultEventDate] = useState(todayStr());
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const [eventsRes, tasksRes, projectsRes] = await Promise.all([
        api.getEvents({ workspaceId: activeWorkspaceId }),
        api.getTasks({ workspaceId: activeWorkspaceId }),
        api.getProjects(activeWorkspaceId),
      ]);
      setEvents(eventsRes.events);
      setTasks(tasksRes.tasks.filter((t) => Boolean(t.dueDate) && t.status !== 'CANCELLED'));
      setProjects(projectsRes.projects);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load calendar');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, notify]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const parsedCursor = useMemo(() => parseLocalDate(cursorDate), [cursorDate]);
  const today = todayStr();

  const monthGrid = useMemo(
    () =>
      getMonthCalendarGrid(
        parsedCursor.getFullYear(),
        parsedCursor.getMonth(),
        weekStartsOn
      ),
    [parsedCursor, weekStartsOn]
  );

  const weekDates = useMemo(
    () => getWeekDates(cursorDate, weekStartsOn),
    [cursorDate, weekStartsOn]
  );

  const weekdayHeaders = useMemo(() => {
    const base = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return weekStartsOn === 1 ? [...base.slice(1), base[0]] : base;
  }, [weekStartsOn]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [tasks]);

  const navigatePeriod = (dir: -1 | 1) => {
    if (view === 'month') setCursorDate((d) => addMonths(d, dir));
    else if (view === 'week') setCursorDate((d) => addDays(d, dir * 7));
    else setCursorDate((d) => addDays(d, dir));
  };

  const openCreateForDate = (dateStr: string) => {
    setEditingEvent(null);
    setDefaultEventDate(dateStr);
    setEventModalOpen(true);
  };

  const periodLabel = useMemo(() => {
    if (view === 'month') {
      return parsedCursor.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
    }
    if (view === 'week') {
      const start = parseLocalDate(weekDates[0]);
      const end = parseLocalDate(weekDates[6]);
      return `${start.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })} – ${end.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
    }
    return parsedCursor.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [view, parsedCursor, weekDates]);

  if (loading) return <PageSkeleton />;

  const dayEvents = eventsByDate.get(cursorDate) ?? [];
  const dayTasks = tasksByDate.get(cursorDate) ?? [];

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg bg-surface border border-border p-0.5">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              aria-label="Previous period"
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(today)}
              className="px-2.5 py-1 text-xs font-medium text-text-primary hover:bg-hover rounded-md"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              aria-label="Next period"
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-text-primary">
            {periodLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-surface border border-border p-0.5">
            {(['month', 'week', 'day'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                  view === v
                    ? 'bg-elevated text-text-primary shadow-df-sm'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => openCreateForDate(cursorDate)}
          >
            <Plus className="w-3.5 h-3.5" />
            New Event
          </Button>
        </div>
      </div>

      {/* Month View */}
      {view === 'month' && (
        <div className="rounded-xl bg-surface border border-border overflow-hidden shadow-df-sm">
          <div className="grid grid-cols-7 border-b border-border bg-elevated/40">
            {weekdayHeaders.map((day) => (
              <div
                key={day}
                className="py-2 px-2 text-center text-[11px] font-semibold uppercase tracking-wider text-text-muted"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border">
            {monthGrid.map((dStr) => {
              const d = parseLocalDate(dStr);
              const inCurrentMonth = d.getMonth() === parsedCursor.getMonth();
              const isToday = dStr === today;
              const cellEvents = eventsByDate.get(dStr) ?? [];
              const cellTasks = tasksByDate.get(dStr) ?? [];

              return (
                <div
                  key={dStr}
                  onClick={() => openCreateForDate(dStr)}
                  className={`min-h-[108px] p-1.5 sm:p-2 cursor-pointer transition-colors hover:bg-hover/40 ${
                    inCurrentMonth ? 'bg-surface' : 'bg-bg/40 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-medium inline-flex items-center justify-center ${
                        isToday
                          ? 'bg-accent text-white font-semibold'
                          : 'text-text-secondary'
                      }`}
                    >
                      {d.getDate()}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {cellEvents.slice(0, 2).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingEvent(ev);
                          setEventModalOpen(true);
                        }}
                        className="w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate text-white"
                        style={{ backgroundColor: ev.color }}
                      >
                        {ev.startTime ? `${ev.startTime} ` : ''}
                        {ev.title}
                      </button>
                    ))}

                    {cellTasks.slice(0, 2).map((t) => {
                      const overdue = isOverdue(t.dueDate, t.status, today);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTask(t);
                          }}
                          className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] truncate border ${
                            overdue
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-400 font-medium'
                              : t.status === 'DONE'
                              ? 'bg-elevated border-border text-text-muted line-through'
                              : 'bg-elevated border-border text-text-primary'
                          }`}
                        >
                          {overdue ? '! ' : '• '}
                          {t.title}
                        </button>
                      );
                    })}

                    {cellEvents.length + cellTasks.length > 4 && (
                      <span className="block text-[10px] text-text-muted px-1">
                        +{cellEvents.length + cellTasks.length - 4} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((dStr) => {
            const d = parseLocalDate(dStr);
            const isToday = dStr === today;
            const wEvents = eventsByDate.get(dStr) ?? [];
            const wTasks = tasksByDate.get(dStr) ?? [];

            return (
              <div
                key={dStr}
                className={`rounded-xl border p-3 flex flex-col min-h-[260px] ${
                  isToday
                    ? 'bg-surface border-accent/60'
                    : 'bg-surface border-border'
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                  <div>
                    <p className="text-[11px] text-text-muted uppercase">
                      {d.toLocaleDateString('en-US', { weekday: 'short' })}
                    </p>
                    <p
                      className={`text-sm font-semibold ${
                        isToday ? 'text-accent' : 'text-text-primary'
                      }`}
                    >
                      {d.getDate()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateForDate(dStr)}
                    aria-label={`Create event on ${dStr}`}
                    className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-hover"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2 flex-1">
                  {wEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setEditingEvent(ev);
                        setEventModalOpen(true);
                      }}
                      className="w-full text-left p-2 rounded-lg text-white text-xs"
                      style={{ backgroundColor: ev.color }}
                    >
                      <p className="font-medium truncate">{ev.title}</p>
                      <p className="text-[10px] opacity-85 mt-0.5">
                        {ev.allDay
                          ? 'All day'
                          : `${formatTime12h(ev.startTime)}${
                              ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''
                            }`}
                      </p>
                    </button>
                  ))}

                  {wTasks.map((t) => {
                    const overdue = isOverdue(t.dueDate, t.status, today);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setEditingTask(t)}
                        className={`w-full text-left p-2 rounded-lg border text-xs ${
                          overdue
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                            : 'bg-elevated border-border text-text-primary'
                        }`}
                      >
                        <p
                          className={`font-medium truncate ${
                            t.status === 'DONE' ? 'line-through text-text-muted' : ''
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[10px] text-text-muted mt-0.5">
                          {overdue ? 'Overdue task' : 'Task deadline'}
                        </p>
                      </button>
                    );
                  })}

                  {wEvents.length === 0 && wTasks.length === 0 && (
                    <p className="text-[11px] text-text-muted pt-4 text-center">
                      Clear
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {view === 'day' && (
        <div className="rounded-xl bg-surface border border-border p-5 space-y-4 shadow-df-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">
              Schedule &amp; Deadlines for {cursorDate}
            </h3>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openCreateForDate(cursorDate)}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Event
            </Button>
          </div>

          {dayEvents.length === 0 && dayTasks.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarIcon}
              title="Nothing scheduled for this day"
              description="Click Add Event to block time on your calendar."
            />
          ) : (
            <div className="space-y-3">
              {dayEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setEditingEvent(ev);
                    setEventModalOpen(true);
                  }}
                  className="w-full text-left p-4 rounded-xl bg-elevated/60 hover:bg-hover border border-border flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="w-1.5 h-10 rounded-full shrink-0"
                      style={{ backgroundColor: ev.color }}
                    />
                    <div>
                      <p className="text-sm font-semibold text-text-primary">
                        {ev.title}
                      </p>
                      {ev.description && (
                        <p className="text-xs text-text-secondary mt-0.5">
                          {ev.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {ev.allDay
                            ? 'All day'
                            : `${formatTime12h(ev.startTime)}${
                                ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''
                              }`}
                        </span>
                        {ev.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {ev.location}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Badge className="bg-elevated text-text-secondary border-border">
                    Event
                  </Badge>
                </button>
              ))}

              {dayTasks.map((t) => {
                const overdue = isOverdue(t.dueDate, t.status, today);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEditingTask(t)}
                    className="w-full text-left p-4 rounded-xl bg-elevated/60 hover:bg-hover border border-border flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      {overdue && <AlertCircle className="w-4 h-4 text-rose-400" />}
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            t.status === 'DONE'
                              ? 'line-through text-text-muted'
                              : 'text-text-primary'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          {t.project?.name ?? 'Personal task'}
                          {t.dueTime ? ` · Due at ${formatTime12h(t.dueTime)}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge
                      className={
                        overdue
                          ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          : 'bg-elevated text-text-secondary border-border'
                      }
                    >
                      {overdue ? 'Overdue' : 'Task Due'}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <EventFormModal
        open={eventModalOpen}
        onClose={() => {
          setEventModalOpen(false);
          setEditingEvent(null);
        }}
        event={editingEvent}
        defaultDate={defaultEventDate}
        projects={projects}
      />

      <TaskFormModal
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        task={editingTask}
        projects={projects}
      />
    </div>
  );
}
