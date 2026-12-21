import React from 'react';

type TableProps = {
  children: React.ReactNode;
  label: string;
  caption?: string;
  className?: string;
};

/** Responsive table frame using the prototype's `.tw` table treatment. */
export function Table({ children, label, caption, className = '' }: TableProps) {
  return (
    <div className="ui-table-wrap">
      <table className={`ui-table ${className}`} aria-label={label}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
