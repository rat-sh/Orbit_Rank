'use client';

import React from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

/**
 * Toggle
 *
 * Accessible toggle switch. Replaces all inline button-toggle patterns.
 */
export function Toggle({ checked, onChange, label, description, disabled = false, id, ariaLabel }: ToggleProps) {
  const switchId = id ?? `toggle-${label?.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        id={switchId}
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="ui-toggle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orbit-pine focus-visible:ring-offset-2"
      >
        <span
          className="sr-only"
        >{ariaLabel}</span>
      </button>
      {(label || description) && (
        <div className="flex flex-col">
          {label && (
            <label htmlFor={switchId} className="cursor-pointer text-sm font-medium text-orbit-ink">
              {label}
            </label>
          )}
          {description && <p className="text-xs text-orbit-muted">{description}</p>}
        </div>
      )}
    </div>
  );
}
