import React, { useId } from 'react';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export function Select({ label, error, options, placeholder, id, className = '', ...props }: SelectProps) {
  const generatedId = useId();
  const inputId = id ?? `select-${generatedId}`;
  return (
    <div className="ui-field">
      {label && <label htmlFor={inputId} className="ui-field__label">{label}{props.required && <span className="ml-1 text-orbit-clay-ink">*</span>}</label>}
      <select id={inputId} {...props} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={error ? `${inputId}-error` : props['aria-describedby']} className={`ui-select ${className}`}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {error && <p id={`${inputId}-error`} className="ui-field__error">{error}</p>}
    </div>
  );
}
