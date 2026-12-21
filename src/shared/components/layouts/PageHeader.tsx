import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="page-heading flex items-start justify-between gap-4">
      <div>
        <h2 className="font-display text-[30px] font-semibold leading-tight tracking-tight text-orbit-ink">{title}</h2>
        {description && <p className="mt-1 text-[14px] text-orbit-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
