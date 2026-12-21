import { useState } from 'react';
import { X } from 'lucide-react';
import { Batch } from '@/shared/types/database.types';
import { ExamDetails, ExamRow } from '../types/exam-creator.types';
import { BatchSelector } from './BatchSelector';

interface UpdateSettingsModalProps {
  exam: ExamRow;
  batches: Batch[];
  onSave: (updates: Partial<ExamDetails>) => Promise<void>;
  onClose: () => void;
}

export function UpdateSettingsModal({
  exam,
  batches,
  onSave,
  onClose,
}: UpdateSettingsModalProps) {
  const scheduled = exam.scheduled_at ? new Date(exam.scheduled_at) : null;
  const [form, setForm] = useState({
    title: exam.title,
    subject: exam.subject ?? '',
    batch_ids: exam.batch_ids ?? (exam.batch_id ? [exam.batch_id] : []),
    duration_minutes: exam.duration_minutes,
    scheduled_date: scheduled ? scheduled.toISOString().slice(0, 10) : '',
    scheduled_time: scheduled ? scheduled.toTimeString().slice(0, 5) : '',
    allow_pyq: exam.allow_pyq ?? false,
    no_reverse_back: exam.no_reverse_back ?? false,
    per_question_time_enabled: !!(exam.per_question_time_seconds),
    per_question_time_seconds: exam.per_question_time_seconds ?? 60,
  });
  const [saving, setSaving] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-lg max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="update-test-title">
        <div className="sticky top-0 flex items-center justify-between border-b border-orbit-line bg-orbit-surface px-6 py-4">
          <h2 id="update-test-title" className="font-display text-lg font-semibold text-orbit-ink">Update test settings</h2>
          <button onClick={onClose} aria-label="Close settings" className="grid h-9 w-9 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="update-exam-title" className="ui-field__label mb-1.5 block">Title</label>
            <input value={form.title} onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
              id="update-exam-title" className="ui-input w-full" />
          </div>
          <div>
            <label htmlFor="update-exam-subject" className="ui-field__label mb-1.5 block">Subject</label>
            <input value={form.subject} onChange={(e) => setForm(p => ({ ...p, subject: e.target.value }))}
              id="update-exam-subject" className="ui-input w-full" />
          </div>
          <div>
            <label className="ui-field__label mb-1.5 block">Batches</label>
            <BatchSelector batches={batches} selected={form.batch_ids} onChange={(ids) => setForm(p => ({ ...p, batch_ids: ids }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="update-exam-duration" className="ui-field__label mb-1.5 block">Duration (min)</label>
              <input type="number" min={5} max={300} value={form.duration_minutes}
                id="update-exam-duration"
                onChange={(e) => setForm(p => ({ ...p, duration_minutes: parseInt(e.target.value) || 60 }))}
                className="ui-input w-full" />
            </div>
            <div>
              <label htmlFor="update-exam-date" className="ui-field__label mb-1.5 block">Date</label>
              <input type="date" value={form.scheduled_date}
                id="update-exam-date"
                onChange={(e) => setForm(p => ({ ...p, scheduled_date: e.target.value }))}
                className="ui-input w-full" />
            </div>
          </div>
          <div>
            <label htmlFor="update-exam-time" className="ui-field__label mb-1.5 block">Time</label>
            <input type="time" value={form.scheduled_time}
              id="update-exam-time"
              onChange={(e) => setForm(p => ({ ...p, scheduled_time: e.target.value }))}
              className="ui-input w-full" />
          </div>
          <div className="space-y-3 border-t border-orbit-line pt-3">
            {[
              { key: 'allow_pyq', label: 'Allow PYQ Practice', desc: 'Students can practice in PYQ section' },
              { key: 'no_reverse_back', label: 'No Reverse Back', desc: 'Students cannot return to previous questions' },
            ].map(({ key, label, desc }) => (
              <div key={key} className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
                <div>
                  <p className="text-sm font-medium text-orbit-ink">{label}</p>
                  <p className="text-xs text-orbit-muted">{desc}</p>
                </div>
                <button type="button" role="switch" aria-checked={Boolean((form as Record<string, unknown>)[key])} aria-label={label} onClick={() => setForm(p => ({ ...p, [key]: !(p as Record<string, unknown>)[key] }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${(form as Record<string, unknown>)[key] ? 'bg-orbit-pine' : 'bg-orbit-line'}`}>
                  <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${(form as Record<string, unknown>)[key] ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
              <div>
                <p className="text-sm font-medium text-orbit-ink">Per-question timer</p>
                <p className="text-xs text-orbit-muted">Auto-advance on timeout.</p>
              </div>
              <button type="button" role="switch" aria-checked={form.per_question_time_enabled} aria-label="Enable a timer for each question" onClick={() => setForm(p => ({ ...p, per_question_time_enabled: !p.per_question_time_enabled }))}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${form.per_question_time_enabled ? 'bg-orbit-pine' : 'bg-orbit-line'}`}>
                <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${form.per_question_time_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
            {form.per_question_time_enabled && (
              <div className="flex items-center gap-3 border-l-2 border-orbit-sage py-2.5 pl-3">
                <label htmlFor="update-exam-seconds" className="whitespace-nowrap text-sm font-medium text-orbit-ink">Seconds per question:</label>
                <input type="number" min={10} max={600} value={form.per_question_time_seconds}
                  id="update-exam-seconds"
                  onChange={(e) => setForm(p => ({ ...p, per_question_time_seconds: parseInt(e.target.value) || 60 }))}
                  className="ui-input w-24 px-2 py-1.5 text-sm font-semibold" />
              </div>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-orbit-line px-6 py-4">
          <button onClick={onClose} className="ui-btn ui-btn--secondary ui-btn--sm">Cancel</button>
          <button
            disabled={saving}
            onClick={async () => { setSaving(true); await onSave(form as unknown as Partial<ExamDetails>); setSaving(false); }}
            className="ui-btn ui-btn--primary ui-btn--sm disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </section>
    </div>
  );
}
