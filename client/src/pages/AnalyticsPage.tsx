import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, FolderKanban, TrendingUp } from 'lucide-react';
import type { AnalyticsData } from '@shared/types';
import { api } from '@/lib/api';
import { TASK_PRIORITY_META, TASK_STATUS_META } from '@/lib/constants';
import { useDeskflow } from '@/context/DeskflowContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageSkeleton } from '@/components/ui/Skeleton';

type Range = '7d' | '30d' | '90d' | 'all';

export function AnalyticsPage() {
  const { activeWorkspaceId, dataVersion, notify } = useDeskflow();
  const [range, setRange] = useState<Range>('30d');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await api.getAnalytics(activeWorkspaceId, range);
      setData(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, range, notify]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading || !data) return <PageSkeleton />;

  const hasData = data.summary.totalTasks > 0 || data.projectProgress.length > 0;
  const maxTrendValue = Math.max(
    1,
    ...data.trend.map((pt) => Math.max(pt.created, pt.completed))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">
            Productivity Analytics
          </h2>
          <p className="text-xs text-text-secondary">
            Live metrics calculated directly from your workspace tasks and projects.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-surface border border-border p-0.5 self-start">
          {(
            [
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: '90d', label: '90 Days' },
              { id: 'all', label: 'All Time' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                range === r.id
                  ? 'bg-elevated text-text-primary shadow-df-sm'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!hasData ? (
        <EmptyState
          icon={BarChart3}
          title="No productivity data yet"
          description="Create and complete tasks or projects to unlock trend charts, priority distributions, and completion rates."
        />
      ) : (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="rounded-xl bg-surface border border-border p-4 shadow-df-sm">
              <p className="text-xs text-text-secondary">Tasks in Range</p>
              <p className="text-2xl font-semibold text-text-primary mt-1.5 tabular-nums">
                {data.summary.totalTasks}
              </p>
            </div>
            <div className="rounded-xl bg-surface border border-border p-4 shadow-df-sm">
              <p className="text-xs text-text-secondary">Completed</p>
              <p className="text-2xl font-semibold text-emerald-400 mt-1.5 tabular-nums">
                {data.summary.completedTasks}
              </p>
            </div>
            <div className="rounded-xl bg-surface border border-border p-4 shadow-df-sm">
              <p className="text-xs text-text-secondary">Completion Rate</p>
              <p className="text-2xl font-semibold text-accent mt-1.5 tabular-nums">
                {data.summary.completionRate}%
              </p>
            </div>
            <div className="rounded-xl bg-surface border border-border p-4 shadow-df-sm">
              <p className="text-xs text-text-secondary">Weekly Completed</p>
              <p className="text-2xl font-semibold text-sky-400 mt-1.5 tabular-nums">
                {data.summary.weeklyCompleted}
              </p>
            </div>
            <div className="rounded-xl bg-surface border border-border p-4 shadow-df-sm">
              <p className="text-xs text-text-secondary">Monthly Completed</p>
              <p className="text-2xl font-semibold text-text-primary mt-1.5 tabular-nums">
                {data.summary.monthlyCompleted}
              </p>
            </div>
          </div>

          {/* Created vs Completed Trend Chart */}
          <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-text-primary">
                  Tasks Created vs Completed Over Time
                </h3>
              </div>
              <div className="flex items-center gap-4 text-xs text-text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-accent/70" />
                  Created
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                  Completed
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <div className="min-w-[520px] h-56 flex items-end gap-2 pt-6 pb-2 px-2 border-b border-border">
                {data.trend.map((pt) => {
                  const createdH = Math.round((pt.created / maxTrendValue) * 160);
                  const completedH = Math.round((pt.completed / maxTrendValue) * 160);
                  return (
                    <div
                      key={pt.date}
                      className="flex-1 flex flex-col items-center justify-end gap-1.5 group"
                      title={`${pt.date}: ${pt.created} created, ${pt.completed} completed`}
                    >
                      <div className="flex items-end gap-1 h-40">
                        <div
                          className="w-3 sm:w-4 rounded-t bg-accent/70 transition-all duration-300"
                          style={{ height: `${Math.max(createdH, pt.created > 0 ? 6 : 2)}px` }}
                        />
                        <div
                          className="w-3 sm:w-4 rounded-t bg-emerald-400 transition-all duration-300"
                          style={{
                            height: `${Math.max(completedH, pt.completed > 0 ? 6 : 2)}px`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-text-muted font-mono">
                        {pt.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* By Priority */}
            <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
              <h3 className="text-sm font-semibold text-text-primary mb-4">
                Tasks by Priority
              </h3>
              <div className="space-y-3.5">
                {data.byPriority.map((item) => {
                  const meta = TASK_PRIORITY_META[item.priority];
                  const pct =
                    data.summary.totalTasks === 0
                      ? 0
                      : Math.round((item.count / data.summary.totalTasks) * 100);
                  return (
                    <div key={item.priority}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-text-primary font-medium">
                          {meta.label}
                        </span>
                        <span className="text-text-secondary tabular-nums">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: meta.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* By Status */}
            <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
              <div className="flex items-center gap-2 mb-4">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-text-primary">
                  Tasks by Status
                </h3>
              </div>
              <div className="space-y-3.5">
                {data.byStatus.map((item) => {
                  const meta = TASK_STATUS_META[item.status];
                  const totalAll = data.byStatus.reduce((acc, s) => acc + s.count, 0);
                  const pct =
                    totalAll === 0 ? 0 : Math.round((item.count / totalAll) * 100);
                  return (
                    <div key={item.status}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-text-primary font-medium">
                          {meta.label}
                        </span>
                        <span className="text-text-secondary tabular-nums">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: meta.dotColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Project Progress */}
            <section className="rounded-xl bg-surface border border-border p-5 shadow-df-sm">
              <div className="flex items-center gap-2 mb-4">
                <FolderKanban className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-text-primary">
                  Project Completion
                </h3>
              </div>
              {data.projectProgress.length === 0 ? (
                <p className="text-xs text-text-muted">No active projects found.</p>
              ) : (
                <div className="space-y-3.5">
                  {data.projectProgress.map((p) => (
                    <div key={p.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-text-primary font-medium truncate pr-2">
                          {p.name}
                        </span>
                        <span className="text-text-secondary tabular-nums shrink-0">
                          {p.completed}/{p.total} ({p.progress}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${p.progress}%`, backgroundColor: p.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
