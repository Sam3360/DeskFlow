import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center border border-dashed border-border rounded-xl bg-surface/40 ${
        compact ? 'px-4 py-8' : 'px-6 py-12'
      }`}
    >
      <div className="w-10 h-10 rounded-lg bg-elevated border border-border flex items-center justify-center text-text-secondary mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-medium text-text-primary">{title}</h3>
      <p className="text-xs text-text-secondary mt-1 max-w-sm leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
