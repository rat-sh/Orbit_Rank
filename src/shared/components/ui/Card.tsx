import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padding?: boolean;
  tone?: 'default' | 'tint' | 'sage' | 'ink';
}

export function Card({ children, className = '', padding = true, tone = 'default', ...props }: CardProps) {
  const toneClass = tone === 'default' ? '' : `ui-card--${tone}`;
  return <section {...props} className={`ui-card ${toneClass} ${className}`}>{padding ? <div className="ui-card__body">{children}</div> : children}</section>;
}

export function CardHeader({ title, description, action, className = '' }: { title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={`ui-card__header ${className}`}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-orbit-ink">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-orbit-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
