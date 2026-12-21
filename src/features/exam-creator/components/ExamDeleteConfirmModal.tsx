import { AlertTriangle } from 'lucide-react';
import { ExamRow } from '../types/exam-creator.types';

interface ExamDeleteConfirmModalProps {
  exam: ExamRow;
  onConfirm: () => void;
  onClose: () => void;
}

export function ExamDeleteConfirmModal({ exam, onConfirm, onClose }: ExamDeleteConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-sm p-6" role="dialog" aria-modal="true" aria-labelledby="delete-exam-title">
        <div className="mb-4 flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orbit-clay-ink" />
          <div>
            <h2 id="delete-exam-title" className="font-display text-lg font-semibold text-orbit-ink">Delete test?</h2>
            <p className="text-xs text-orbit-muted">This cannot be undone</p>
          </div>
        </div>
        <p className="mb-1 text-sm text-orbit-muted">
          You are about to permanently delete <span className="font-semibold text-orbit-ink">&quot;{exam.title}&quot;</span> and all its questions.
        </p>
        {exam.hasAttempts && (
          <p className="mt-3 rounded-md bg-orbit-saf-bg px-3 py-2 text-xs text-orbit-saf-ink">
            Students have already attempted this test. Their submission data will remain, but the test will be removed.
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button onClick={onClose}
            className="ui-btn ui-btn--secondary">Cancel</button>
          <button onClick={onConfirm}
            className="ui-btn ui-btn--danger">
            Delete
          </button>
        </div>
      </section>
    </div>
  );
}
