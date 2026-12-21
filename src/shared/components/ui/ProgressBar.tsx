import React from 'react';

type ProgressBarProps = {
  value: number;
  max?: number;
  label: string;
  tone?: 'primary' | 'saf' | 'clay';
  className?: string;
};

/** Accessible progress indicator using the prototype's `.progress` treatment. */
export function ProgressBar({ value, max = 100, label, tone = 'primary', className = '' }: ProgressBarProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value) ? Math.min(Math.max(value, 0), safeMax) : 0;
  const percentage = (safeValue / safeMax) * 100;
  const toneClass = tone === 'primary' ? '' : `ui-progress__value--${tone}`;

  return (
    <div className={`ui-progress ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={safeMax} aria-valuenow={safeValue}>
      <div className={`ui-progress__value ${toneClass}`} style={{ width: `${percentage}%` }} />
    </div>
  );
}
