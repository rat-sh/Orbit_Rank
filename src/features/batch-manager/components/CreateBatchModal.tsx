import { X, Users, Calendar, Clock } from 'lucide-react';
import { BatchFormData } from '../types/batch.types';
import { getDatesForDays } from '../utils/batch.utils';

interface CreateBatchModalProps {
  form: BatchFormData;
  saving: boolean;
  setForm: React.Dispatch<React.SetStateAction<BatchFormData>>;
  onCreateBatch: () => Promise<void>;
  onClose: () => void;
}

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CreateBatchModal({
  form,
  saving,
  setForm,
  onCreateBatch,
  onClose,
}: CreateBatchModalProps) {
  const toggleDay = (day: number) => {
    setForm((prev) => ({
      ...prev,
      selectedDays: prev.selectedDays.includes(day)
        ? prev.selectedDays.filter((d) => d !== day)
        : [...prev.selectedDays, day],
    }));
  };

  const datesCount = getDatesForDays(form.startDate, form.endDate, form.selectedDays).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-lg max-h-[92vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="create-batch-title">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-orbit-line bg-orbit-surface px-6 py-4">
          <div>
            <h2 id="create-batch-title" className="font-display text-lg font-semibold text-orbit-ink">Create a batch</h2>
            <p className="mt-0.5 text-xs text-orbit-muted">Set up the group and an optional recurring class schedule.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close create batch dialog" className="grid h-9 w-9 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-orbit-ink">
              <Users className="h-4 w-4 text-orbit-pine" /> Batch details
            </h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="batch-name" className="ui-field__label mb-1.5 block">
                  Batch name <span className="text-orbit-clay-ink">*</span>
                </label>
                <input
                  type="text"
                  id="batch-name"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Batch A - Physics"
                  className="ui-input w-full"
                />
              </div>
              <div>
                <label htmlFor="batch-subject" className="ui-field__label mb-1.5 block">Subject</label>
                <input
                  type="text"
                  id="batch-subject"
                  value={form.subject}
                  onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="e.g., Physics, Mathematics"
                  className="ui-input w-full"
                />
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-orbit-ink">
              <Calendar className="h-4 w-4 text-orbit-pine" /> Class schedule
              <span className="text-xs font-normal text-orbit-muted">(optional · appears on Calendar)</span>
            </h3>
            <p className="mb-3 text-xs text-orbit-muted">
              Select recurring class days and they will be automatically added to the Calendar.
            </p>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {DAYS_OF_WEEK.map((day, idx) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  aria-pressed={form.selectedDays.includes(idx)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    form.selectedDays.includes(idx)
                      ? 'bg-orbit-pine text-white'
                      : 'text-orbit-muted hover:bg-orbit-bg hover:text-orbit-ink'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label htmlFor="batch-class-time" className="ui-field__label mb-1.5 block">
                  <Clock className="mr-1 inline h-3.5 w-3.5" />Class time
                </label>
                <input
                  type="time"
                  id="batch-class-time"
                  value={form.classTime}
                  onChange={(e) => setForm((p) => ({ ...p, classTime: e.target.value }))}
                  className="ui-input w-full"
                />
              </div>
              <div>
                <label htmlFor="batch-duration" className="ui-field__label mb-1.5 block">Duration</label>
                <input
                  type="text"
                  id="batch-duration"
                  value={form.duration}
                  onChange={(e) => setForm((p) => ({ ...p, duration: e.target.value }))}
                  placeholder="e.g., 2 hours"
                  className="ui-input w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="batch-start-date" className="ui-field__label mb-1.5 block">Schedule from</label>
                <input
                  type="date"
                  id="batch-start-date"
                  value={form.startDate}
                  onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="ui-input w-full"
                />
              </div>
              <div>
                <label htmlFor="batch-end-date" className="ui-field__label mb-1.5 block">Schedule until</label>
                <input
                  type="date"
                  id="batch-end-date"
                  value={form.endDate}
                  onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                  className="ui-input w-full"
                />
              </div>
            </div>

            {form.classTime && form.startDate && form.endDate && form.selectedDays.length > 0 && (
              <p className="mt-2 text-xs font-medium text-orbit-sage-ink">
                ✓ {datesCount} class sessions will be added to Calendar
              </p>
            )}
          </div>

          <p className="rounded-md bg-orbit-bg px-3 py-2.5 text-xs text-orbit-muted">
            A unique join code will be auto-generated for this batch. Share it with students so they can enroll themselves.
          </p>

          <div className="flex flex-wrap-reverse justify-end gap-2 border-t border-orbit-line pt-4">
            <button type="button"
              onClick={onCreateBatch}
              disabled={saving}
              className="ui-btn ui-btn--primary"
            >
              {saving ? 'Creating…' : 'Create Batch'}
            </button>
            <button type="button"
              onClick={onClose}
              className="ui-btn ui-btn--secondary"
            >
              Cancel
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
