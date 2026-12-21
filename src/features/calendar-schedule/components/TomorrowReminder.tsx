import { Calendar as CalendarIcon, Clock, BookOpen, Pencil, Trash2 } from 'lucide-react';
import { Schedule } from '../types/calendar.types';
import { formatTime, toLocalDateString } from '@/shared/utils/date.utils';

interface TomorrowReminderProps {
  tomorrow: Date;
  tomorrowSchedules: Schedule[];
  loading: boolean;
  onEdit: (schedule: Schedule) => void;
  onDelete: (id: string) => void;
}

export function TomorrowReminder({
  tomorrow,
  tomorrowSchedules,
  loading,
  onEdit,
  onDelete,
}: TomorrowReminderProps) {
  const tomorrowClasses = tomorrowSchedules;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-orbit-line pb-3">
        <CalendarIcon className="h-4 w-4 text-orbit-pine" />
        <h2 className="font-display text-lg font-semibold text-orbit-ink">Tomorrow</h2>
        <span className="ml-auto text-sm text-orbit-muted">
          {toLocalDateString(tomorrow)}
        </span>
      </div>

      {loading ? (
        <div className="py-6 text-sm text-orbit-muted" role="status">Loading…</div>
      ) : tomorrowSchedules.length === 0 ? (
        <div className="py-6 text-sm text-orbit-muted">
          <Clock className="mb-2 h-5 w-5 text-orbit-muted" />
          <p>No classes or tasks scheduled for tomorrow</p>
        </div>
      ) : (
        <div className="space-y-5">
          {tomorrowClasses.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="h-4 w-4 text-orbit-pine" />
                <p className="text-sm font-medium text-orbit-ink">Classes</p>
              </div>
              <div className="divide-y divide-orbit-line">
                {tomorrowClasses.map((cls) => (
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
                      <button aria-label={`Edit ${cls.subject}`} onClick={() => onEdit(cls)} className="ui-icon-button" title="Edit"><Pencil className="w-4 h-4" /></button>
                      <button aria-label={`Delete ${cls.subject}`} onClick={() => onDelete(cls.id)} className="ui-icon-button text-orbit-clay-ink" title="Delete"><Trash2 className="w-4 h-4" /></button>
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
