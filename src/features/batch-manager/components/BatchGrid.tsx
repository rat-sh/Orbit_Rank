import { Users, Trash2, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Batch } from '../types/batch.types';

interface BatchGridProps {
  batches: Batch[];
  onDeleteBatch: (batchId: string, batchName: string) => void;
  onOpenCreate: () => void;
  onOpenBatch: (batchId: string) => void;
}

export function BatchGrid({ batches, onDeleteBatch, onOpenCreate, onOpenBatch }: BatchGridProps) {
  if (batches.length === 0) {
    return (
      <div className="py-16 text-center">
        <Users className="mx-auto mb-4 h-7 w-7 text-orbit-pine" strokeWidth={1.6} aria-hidden="true" />
        <h3 className="font-display text-xl font-semibold text-orbit-ink">No batches yet</h3>
        <p className="mb-6 mt-1 text-sm text-orbit-muted">Create your first batch to start adding students.</p>
        <button
          onClick={onOpenCreate}
          className="ui-btn ui-btn--primary"
        >
          Create Batch
        </button>
      </div>
    );
  }

  return (
    <div className="divide-y divide-orbit-line">
      {batches.map((batch) => (
        <article key={batch.id} className="flex flex-wrap items-center gap-x-8 gap-y-4 py-5">
          <div className="flex min-w-[220px] flex-1 items-start gap-3">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-orbit-pine" strokeWidth={1.7} aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-orbit-ink">{batch.name}</p>
              <p className="mt-1 text-xs text-orbit-muted">
                {batch.subject && <span className="mr-2">{batch.subject}</span>}
                {batch.studentCount} student{batch.studentCount !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-xs text-orbit-muted">Join code</span>
            <code className="max-w-40 truncate rounded bg-orbit-bg px-2.5 py-1.5 font-mono text-sm text-orbit-ink">
              {batch.join_code}
            </code>
            <button
              onClick={() => {
                navigator.clipboard.writeText(batch.join_code);
                toast.success('Join code copied!');
              }}
              className="ui-icon-button"
              title="Copy join code"
              aria-label={`Copy join code for ${batch.name}`}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button type="button" onClick={() => onOpenBatch(batch.id)} className="ui-link text-sm font-semibold">
              Open batch
            </button>
            <button type="button" onClick={() => onDeleteBatch(batch.id, batch.name)} className="ui-icon-button text-orbit-clay-ink" title="Delete batch" aria-label={`Delete ${batch.name}`}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
