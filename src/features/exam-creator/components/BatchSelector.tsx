import { useState, useRef } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { Batch } from '@/shared/types/database.types';
import { useClickOutside } from '@/shared/hooks/useClickOutside';

interface BatchSelectorProps {
  batches: Batch[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

export function BatchSelector({ batches, selected, onChange }: BatchSelectorProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => setOpen(false));

  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

  const selectedBatches = batches.filter((b) => selected.includes(b.id));

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="ui-input flex cursor-pointer items-center justify-between text-left"
      >
        <span className="flex-1 text-left truncate">
          {selectedBatches.length === 0
            ? <span className="text-gray-400">Select batches…</span>
            : selectedBatches.map((b) => b.name).join(', ')}
        </span>
        <ChevronDown className={`ml-2 h-4 w-4 shrink-0 text-orbit-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {selectedBatches.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selectedBatches.map((b) => (
            <span key={b.id} className="ui-pill ui-pill--pine">
              {b.name}
              <button type="button" aria-label={`Remove ${b.name}`} onClick={() => toggle(b.id)} className="ml-0.5 rounded-full hover:text-orbit-ink">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-orbit-line bg-orbit-surface py-1 shadow-[var(--orbit-shadow-menu)]">
          {batches.length === 0 ? (
            <p className="px-3 py-2 text-xs text-orbit-muted">
              No batches. <a href="/teacher/batches" className="ui-link underline">Create one first.</a>
            </p>
          ) : (
            batches.map((b) => (
              <label key={b.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 transition-colors hover:bg-orbit-bg">
                <input
                  type="checkbox"
                  checked={selected.includes(b.id)}
                  onChange={() => toggle(b.id)}
                  className="h-4 w-4 rounded border-orbit-line accent-orbit-pine focus-visible:ring-2 focus-visible:ring-orbit-pine"
                />
                <span className="text-sm text-orbit-ink">{b.name}</span>
                {b.subject && <span className="ml-auto text-xs text-orbit-muted">{b.subject}</span>}
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}
