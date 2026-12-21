import { Clock, Users, BookOpen, Pencil, Trash2 } from 'lucide-react';
import { Schedule } from '../types/calendar.types';
import { formatTime, toLocalDateString } from '@/shared/utils/date.utils';

interface TodayReminderProps {
  today: Date;
  todaySchedules: Schedule[];
  loading: boolean;
  onEdit: (schedule: Schedule) => void;
  onDelete: (id: string) => void;
}

export function TodayReminder({
  today,
  todaySchedules,
  loading,
  onEdit,
  onDelete,
}: TodayReminderProps) {
  const todayClasses = todaySchedules;
  const todayBatches = [...new Set(todaySchedules.map((s) => s.batch_name))];

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-orbit-line pb-3">
        <Clock className="h-4 w-4 text-orbit-pine" />
        <h2 className="font-display text-lg font-semibold text-orbit-ink">Today&apos;s reminder</h2>
        <span className="ml-auto text-sm text-orbit-muted">
          {toLocalDateString(today)}
        </span>
      </div>

      {loading ? (
        <div className="py-6 text-sm text-orbit-muted" role="status">Loading…</div>
      ) : todaySchedules.length === 0 ? (
        <div className="py-6 text-sm text-orbit-muted">
          <Clock className="mb-2 h-5 w-5 text-orbit-muted" />
          <p>No classes or exams scheduled for today</p>
        </div>
      ) : (
        <div className="space-y-5">
          {todayBatches.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Users className="h-4 w-4 text-orbit-pine" />
                <p className="text-sm font-medium text-orbit-ink">Active batches today</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {todayBatches.map((b, i) => (
                  <span key={i} className="rounded-md bg-orbit-bg px-2.5 py-1 text-sm text-orbit-ink">
                    {b}
                  </span>
                ))}
              </div>
            </div>
          )}

          {todayClasses.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="h-4 w-4 text-orbit-pine" />
                <p className="text-sm font-medium text-orbit-ink">Classes today</p>
              </div>
              <div className="divide-y divide-orbit-line">
                {todayClasses.map((cls) => (
                  <div key={cls.id} className="group flex items-center gap-3 py-3">
                    <Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-orbit-muted" />
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium text-orbit-ink">{cls.subject}</p>
                      <p className="truncate text-sm text-orbit-muted">{cls.batch_name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm text-orbit-pine">{formatTime(cls.start_time)}</p>
                      <p className="text-xs text-orbit-muted">{cls.duration}</p>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button aria-label={`Edit ${cls.subject}`} onClick={() => onEdit(cls)} className="ui-icon-button" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button aria-label={`Delete ${cls.subject}`} onClick={() => onDelete(cls.id)} className="ui-icon-button text-orbit-clay-ink" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}
    </section>
  );
}
