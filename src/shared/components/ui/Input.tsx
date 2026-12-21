import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className = '', ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? `field-${generatedId}`;
  return (
    <div className="ui-field">
      {label && <label htmlFor={inputId} className="ui-field__label">{label}{props.required && <span className="ml-1 text-orbit-clay-ink">*</span>}</label>}
      <input id={inputId} {...props} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : props['aria-describedby']} className={`ui-input ${className}`} />
      {hint && !error && <p id={`${inputId}-hint`} className="ui-field__hint">{hint}</p>}
      {error && <p id={`${inputId}-error`} className="ui-field__error">{error}</p>}
    </div>
  );
}
