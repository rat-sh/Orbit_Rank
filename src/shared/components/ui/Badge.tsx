import React from 'react';

type BadgeVariant = 'default' | 'indigo' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'gray' | 'orange' | 'pine' | 'sage' | 'saf' | 'clay' | 'mul';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  className?: string;
}

const variantMap: Record<BadgeVariant, string> = {
  default: 'ui-pill--neutral', indigo: 'ui-pill--pine', green: 'ui-pill--sage', yellow: 'ui-pill--saf',
  red: 'ui-pill--clay', blue: 'ui-pill--pine', purple: 'ui-pill--mul', gray: 'ui-pill--neutral',
  orange: 'ui-pill--saf', pine: 'ui-pill--pine', sage: 'ui-pill--sage', saf: 'ui-pill--saf', clay: 'ui-pill--clay', mul: 'ui-pill--mul',
};

export function Badge({ children, variant = 'default', size = 'md', className = '' }: BadgeProps) {
  return <span className={`ui-pill ${variantMap[variant]} ${size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : ''} ${className}`}>{children}</span>;
}
