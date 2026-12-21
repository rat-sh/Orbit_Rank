import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <Icon className="mb-5 h-7 w-7 text-orbit-pine" strokeWidth={1.6} aria-hidden="true" />
      <h3 className="mb-1 text-base font-semibold text-orbit-ink">{title}</h3>
      {description && (
        <p className="mb-4 max-w-xs text-sm text-orbit-muted">{description}</p>
      )}
      {action}
    </div>
  );
}
