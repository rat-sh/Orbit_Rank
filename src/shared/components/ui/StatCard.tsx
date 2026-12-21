import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  iconBg?: string;
  iconColor?: string;
  trend?: string;
  trendUp?: boolean;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  trendUp,
}: StatCardProps) {
  return (
    <div className="ui-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orbit-muted">{label}</p>
          <p className="font-display mt-1 text-2xl font-semibold text-orbit-ink">{value}</p>
          {trend && (
            <p className={`mt-1 text-xs font-medium ${trendUp ? 'text-orbit-sage-ink' : 'text-orbit-clay-ink'}`}>
              {trend}
            </p>
          )}
        </div>
        <Icon className="h-5 w-5 text-orbit-pine" strokeWidth={1.7} aria-hidden="true" />
      </div>
    </div>
  );
}
