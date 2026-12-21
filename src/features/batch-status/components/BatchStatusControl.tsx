'use client';

import { useRef, useState } from 'react';
import { BookOpen, Plus, Users, X, LogOut, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useStudent } from '@/contexts/StudentContext';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { useBatchStatus } from '@/features/batch-status/hooks/useBatchStatus';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';

export function BatchStatusControl() {
  const { joinBatch } = useStudent();
  const { batches, reload, leaveBatch, loading, error } = useBatchStatus();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => setOpen(false));

  const handleJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return;
    setSaving(true);
    const joined = await joinBatch(code);
    setSaving(false);
    if (!joined) {
      toast.error('Could not join this batch. Check the code and try again.');
      return;
    }
    toast.success(`Joined ${joined.batchName}`);
    setCode('');
    setAdding(false);
    await reload();
  };

  const handleLeave = async (batchId: string, batchName: string) => {
    if (!confirm(`Are you sure you want to leave ${batchName}?`)) return;
    await leaveBatch(batchId, batchName);
  };

  const primaryBatch = batches[0];
  const triggerLabel = error
    ? 'Batches unavailable'
    : loading && !primaryBatch
      ? 'Loading batches'
      : primaryBatch?.name ?? 'My batches';

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Open batch status"
        aria-expanded={open}
        aria-controls="student-batch-menu"
        className="ui-btn ui-btn--secondary ui-btn--sm max-w-[18rem]"
      >
        <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{triggerLabel}{batches.length > 1 ? ` +${batches.length - 1}` : ''}</span>
      </button>

      {open && (
        <section id="student-batch-menu" className="ui-menu right-0 top-12 w-[min(22rem,calc(100vw-2rem))] p-4" aria-label="Your batches">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-orbit-ink">Your batches</h2>
              <p className="mt-0.5 text-xs text-orbit-muted">Classes available to your account</p>
            </div>
            <button type="button" className="ui-icon-button h-8 w-8" onClick={() => setOpen(false)} aria-label="Close batch menu">
              <X className="h-4 w-4" />
            </button>
          </header>

          {loading && <p role="status" className="py-2 text-sm text-orbit-muted">Loading batches…</p>}
          {error ? (
            <div role="alert" className="space-y-3 py-2">
              <p className="text-sm text-orbit-muted">Your batch list could not be loaded.</p>
              <Button type="button" variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void reload()}>Retry</Button>
            </div>
          ) : batches.length === 0 && !loading ? (
            <p className="py-4 text-center text-sm text-orbit-muted">No batch joined yet.</p>
          ) : (
            <div className="divide-y divide-orbit-line">
              {batches.map((batch) => (
                <article key={batch.id} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-orbit-ink">{batch.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-orbit-muted">
                      <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {batch.teacherName}{batch.subject ? ` · ${batch.subject}` : ''}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => void handleLeave(batch.id, batch.name)} aria-label={`Leave ${batch.name}`} icon={<LogOut className="h-4 w-4" />} />
                </article>
              ))}
            </div>
          )}

          {adding ? (
            <form onSubmit={handleJoin} className="mt-3 space-y-3 border-t border-orbit-line pt-3">
              <Input
                label="Batch code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="Enter batch code"
                autoComplete="off"
                spellCheck={false}
                className="font-mono uppercase tracking-widest"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
                <Button type="submit" size="sm" loading={saving} disabled={!code.trim()}>Join batch</Button>
              </div>
            </form>
          ) : (
            <Button type="button" variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setAdding(true)} icon={<Plus className="h-4 w-4" />}>
              Join another batch
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
