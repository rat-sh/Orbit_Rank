import { X } from 'lucide-react';
import { ModalMode, ScheduleFormData } from '../types/calendar.types';
import type { Batch } from '@/features/batch-manager/types/batch.types';

interface ScheduleFormModalProps {
  modalMode: ModalMode;
  form: ScheduleFormData;
  batches: Batch[];
  batchesLoading: boolean;
  saving: boolean;
  setForm: React.Dispatch<React.SetStateAction<ScheduleFormData>>;
  onSave: () => Promise<void>;
  onClose: () => void;
}

export function ScheduleFormModal({
  modalMode,
  form,
  batches,
  batchesLoading,
  saving,
  setForm,
  onSave,
  onClose,
}: ScheduleFormModalProps) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <section className="ui-card--dialog w-full max-w-md max-h-[90vh] overflow-y-auto p-6" role="dialog" aria-modal="true" aria-labelledby="schedule-form-title">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="schedule-form-title" className="font-display text-lg font-semibold text-orbit-ink">
            {modalMode === 'add' ? 'Add Schedule' : 'Edit Schedule'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close schedule dialog" className="grid h-9 w-9 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-bg">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="schedule-batch-id" className="ui-field__label mb-1 block">Batch</label>
            <select
              id="schedule-batch-id"
              required
              value={form.batch_id}
              disabled={batchesLoading || batches.length === 0}
              onChange={(e) => {
                const batch = batches.find((item) => item.id === e.target.value);
                setForm((prev) => ({ ...prev, batch_id: e.target.value, batch_name: batch?.name ?? '' }));
              }}
              className="ui-input w-full"
            >
              <option value="">{batchesLoading ? 'Loading batches…' : 'Select a batch'}</option>
              {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="schedule-subject" className="ui-field__label mb-1 block">Subject / title</label>
            <input
              type="text"
              id="schedule-subject"
              value={form.subject}
              onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
              placeholder="e.g., Quantum Mechanics"
              className="ui-input w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="schedule-time" className="ui-field__label mb-1 block">Time</label>
              <input
                type="time"
                id="schedule-time"
                value={form.start_time}
                onChange={(e) => setForm((prev) => ({ ...prev, start_time: e.target.value }))}
                className="ui-input w-full"
              />
            </div>
            <div>
              <label htmlFor="schedule-duration" className="ui-field__label mb-1 block">Duration</label>
              <input
                type="text"
                id="schedule-duration"
                value={form.duration}
                onChange={(e) => setForm((prev) => ({ ...prev, duration: e.target.value }))}
                placeholder="e.g., 2 hours"
                className="ui-input w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="schedule-date" className="ui-field__label mb-1 block">Date</label>
            <input
              type="date"
              id="schedule-date"
              value={form.schedule_date}
              onChange={(e) => setForm((prev) => ({ ...prev, schedule_date: e.target.value }))}
              className="ui-input w-full"
            />
          </div>

          <button type="button"
            onClick={onSave}
            disabled={saving}
            className="ui-btn ui-btn--primary w-full"
          >
            {saving ? 'Saving…' : modalMode === 'add' ? 'Add Schedule' : 'Save Changes'}
          </button>
        </div>
      </section>
    </div>
  );
}
