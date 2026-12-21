import { Play } from 'lucide-react';
import { Batch } from '@/shared/types/database.types';
import { ExamDetails } from '../types/exam-creator.types';
import { BatchSelector } from './BatchSelector';
import { Toggle } from '@/shared/components/ui/Toggle';

interface ExamDetailsStepProps {
  details: ExamDetails;
  setDetails: React.Dispatch<React.SetStateAction<ExamDetails>>;
  batches: Batch[];
}

export function ExamDetailsStep({ details, setDetails, batches }: ExamDetailsStepProps) {
  return (
    <section aria-labelledby="exam-details-heading">
      <div className="mb-5">
        <h3 id="exam-details-heading" className="font-display text-xl font-semibold tracking-tight text-orbit-ink">Exam details</h3>
        <p className="mt-0.5 text-sm text-orbit-muted">Set up the basic information for this exam.</p>
      </div>
      <div className="space-y-5">
        {/* Title + Subject */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="exam-title" className="ui-field__label mb-1.5 block">Exam title <span className="text-orbit-clay-ink">*</span></label>
            <input type="text" value={details.title}
              id="exam-title"
              onChange={(e) => setDetails((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Physics Mid-Term Test"
              className="ui-input w-full" />
          </div>
          <div>
            <label htmlFor="exam-subject" className="ui-field__label mb-1.5 block">Subject <span className="text-orbit-clay-ink">*</span></label>
            <input type="text" value={details.subject}
              id="exam-subject"
              onChange={(e) => setDetails((p) => ({ ...p, subject: e.target.value }))}
              placeholder="e.g., Physics"
              className="ui-input w-full" />
          </div>
        </div>

        {/* Batch + Duration */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="ui-field__label mb-1.5 block">Batches <span className="text-orbit-clay-ink">*</span></label>
            <BatchSelector batches={batches} selected={details.batch_ids}
              onChange={(ids) => setDetails((p) => ({ ...p, batch_ids: ids }))} />
          </div>
          <div>
            <label htmlFor="exam-duration" className="ui-field__label mb-1.5 block">Duration (minutes)</label>
            <input type="number" min={5} max={300} value={details.duration_minutes}
              id="exam-duration"
              onChange={(e) => setDetails((p) => ({ ...p, duration_minutes: parseInt(e.target.value) || 60 }))}
              className="ui-input w-full" />
          </div>
        </div>

        {/* Instant vs Scheduled */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4 border-y border-orbit-line py-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-orbit-ink">
                <Play className="h-4 w-4 text-orbit-sage-ink" /> Instant exam
              </p>
              <p className="mt-0.5 text-xs text-orbit-muted">Skip the schedule. Students can join for 60 minutes after you publish.</p>
            </div>
            <Toggle checked={details.is_instant} onChange={(value) => setDetails((p) => ({ ...p, is_instant: value }))} ariaLabel="Publish as an instant exam" />
          </div>
        </div>

        {/* Date + Time (Optional per 4.2 architectural rules) */}
        {!details.is_instant && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exam-scheduled-date" className="ui-field__label mb-1.5 block">Scheduled date <span className="font-normal text-orbit-muted">(optional)</span></label>
              <input type="date" value={details.scheduled_date}
                id="exam-scheduled-date"
                onChange={(e) => setDetails((p) => ({ ...p, scheduled_date: e.target.value }))}
                className="ui-input w-full" />
            </div>
            <div>
              <label htmlFor="exam-scheduled-time" className="ui-field__label mb-1.5 block">Scheduled time <span className="font-normal text-orbit-muted">(optional)</span></label>
              <input type="time" value={details.scheduled_time}
                id="exam-scheduled-time"
                onChange={(e) => setDetails((p) => ({ ...p, scheduled_time: e.target.value }))}
                className="ui-input w-full" />
            </div>
          </div>
        )}

        {/* Exam Rules */}
        <div>
          <h4 className="mb-3 text-sm font-semibold text-orbit-ink">Exam rules</h4>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
              <div>
                <p className="text-sm font-medium text-orbit-ink">Teacher grades written answers</p>
                <p className="text-xs text-orbit-muted">Written-answer scores stay private until you finish grading and release results.</p>
              </div>
              <Toggle checked={details.manual_grading_required} onChange={(value) => setDetails((p) => ({ ...p, manual_grading_required: value }))} ariaLabel="Require teacher grading for written answers" />
            </div>

            <div className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
              <div>
                <p className="text-sm font-medium text-orbit-ink">Allow PYQ practice</p>
                <p className="text-xs text-orbit-muted">Students can practice in the PYQ section.</p>
              </div>
              <Toggle checked={details.allow_pyq} onChange={(value) => setDetails((p) => ({ ...p, allow_pyq: value }))} ariaLabel="Allow previous-year question practice" />
            </div>

            <div className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
              <div>
                <p className="text-sm font-medium text-orbit-ink">No reverse back</p>
                <p className="text-xs text-orbit-muted">Students cannot return to a previous question.</p>
              </div>
              <Toggle checked={details.no_reverse_back} onChange={(value) => setDetails((p) => ({ ...p, no_reverse_back: value }))} ariaLabel="Prevent students from returning to previous questions" />
            </div>

            <div className="flex items-center justify-between gap-4 border-b border-orbit-line py-3">
              <div>
                <p className="text-sm font-medium text-orbit-ink">Per-question timer</p>
                <p className="text-xs text-orbit-muted">Auto-advance to the next question on timeout.</p>
              </div>
              <Toggle checked={details.per_question_time_enabled} onChange={(value) => setDetails((p) => ({ ...p, per_question_time_enabled: value }))} ariaLabel="Enable a timer for each question" />
            </div>

            {details.per_question_time_enabled && (
              <div className="ml-3 flex items-center gap-3 border-l-2 border-orbit-sage pl-3 py-2.5">
                <label htmlFor="exam-seconds-per-question" className="whitespace-nowrap text-sm font-medium text-orbit-ink">Seconds per question:</label>
                <input type="number" min={10} max={600} value={details.per_question_time_seconds}
                  id="exam-seconds-per-question"
                  onChange={(e) => setDetails((p) => ({ ...p, per_question_time_seconds: parseInt(e.target.value) || 60 }))}
                  className="ui-input w-24 px-2 py-1.5 text-center text-sm font-semibold" />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
