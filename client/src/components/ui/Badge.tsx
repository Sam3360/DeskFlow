import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function Badge({ children, className = '', style }: BadgeProps) {
  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-md border leading-tight ${className}`}
    >
      {children}
    </span>
  );
}
