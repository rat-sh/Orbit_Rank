'use client';

import { ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { formatTime } from '@/shared/utils/date.utils';
import { CalendarEvent } from '../types/calendar.types';

interface MonthCalendarProps {
  currentDate: Date;
  selectedDate: string;
  schedules: CalendarEvent[];
  view: 'month' | 'week';
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onSelectDate: (date: string) => void;
  onSelectSchedule: (schedule: CalendarEvent) => void;
}

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const startOfWeek = (date: Date) => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
};

export function MonthCalendar({
  currentDate,
  selectedDate,
  schedules,
  view,
  onPrevious,
  onNext,
  onToday,
  onSelectDate,
  onSelectSchedule,
}: MonthCalendarProps) {
  const days = view === 'week'
    ? Array.from({ length: 7 }, (_, index) => {
      const date = startOfWeek(currentDate);
      date.setDate(date.getDate() + index);
      return date;
    })
    : (() => {
      const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
      return Array.from({ length: 42 }, (_, index) => {
        const date = new Date(first);
        date.setDate(first.getDate() + index);
        return date;
      });
    })();
  const title = view === 'month'
    ? currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : (() => {
      const first = startOfWeek(currentDate);
      const last = new Date(first);
      last.setDate(first.getDate() + 6);
      const firstLabel = first.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const lastLabel = last.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      return `${firstLabel} – ${lastLabel}`;
    })();

  const eventsFor = (date: Date) => schedules
    .filter((schedule) => schedule.schedule_date === dateKey(date))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  return (
    <section className="ui-card overflow-hidden" aria-label={view === 'month' ? 'Month calendar' : 'Week calendar'}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orbit-line px-4 py-3 sm:px-5">
        <h2 className="font-display text-lg font-semibold text-orbit-ink">{title}</h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onPrevious} aria-label={view === 'month' ? 'Previous month' : 'Previous week'} className="ui-icon-button"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={onToday} className="ui-btn ui-btn--secondary ui-btn--sm">Today</button>
          <button type="button" onClick={onNext} aria-label={view === 'month' ? 'Next month' : 'Next week'} className="ui-icon-button"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      <div className={`grid grid-cols-7 ${view === 'month' ? 'auto-rows-[minmax(82px,1fr)]' : 'auto-rows-[minmax(210px,1fr)]'}`}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((weekday) => <div key={weekday} className="border-b border-orbit-line bg-orbit-bg/60 px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-orbit-muted">{weekday}</div>)}
        {days.map((date) => {
          const key = dateKey(date);
          const isCurrentMonth = date.getMonth() === currentDate.getMonth();
          const isToday = key === dateKey(new Date());
          const isSelected = key === selectedDate;
          const events = eventsFor(date);
          return (
            <div key={key} className={`min-w-0 border-b border-r border-orbit-line p-1.5 sm:p-2 ${isSelected ? 'bg-orbit-pine-bg/50' : 'bg-orbit-surface'} ${view === 'month' && !isCurrentMonth ? 'opacity-45' : ''}`}>
              <button type="button" aria-pressed={isSelected} onClick={() => onSelectDate(key)} className={`grid h-7 min-w-7 place-items-center rounded-full px-1 text-xs font-medium transition ${isSelected ? 'bg-orbit-pine text-orbit-on-primary' : isToday ? 'border border-orbit-pine text-orbit-pine' : 'text-orbit-ink hover:bg-orbit-bg'}`}>{date.getDate()}</button>
              <div className={`mt-1 ${view === 'month' ? 'space-y-1' : 'mt-3 space-y-2'}`}>
                {events.slice(0, view === 'month' ? 2 : 10).map((event) => (
                  <button type="button" key={event.id} onClick={() => onSelectSchedule(event)} title={`${formatTime(event.start_time)} · ${event.subject} · ${event.batch_name}`} className={`block w-full truncate rounded-md px-1.5 py-1 text-left text-[10px] leading-tight transition hover:ring-1 hover:ring-orbit-pine ${event.type === 'exam' ? 'bg-orbit-saf-bg text-orbit-saf-ink' : 'bg-orbit-pine-bg text-orbit-pine'}`}>
                    {view === 'week' && <span className="font-semibold">{formatTime(event.start_time)} </span>}{event.subject || event.batch_name}
                  </button>
                ))}
                {view === 'month' && events.length > 2 && <button type="button" onClick={() => onSelectDate(key)} className="px-1 text-[10px] font-medium text-orbit-muted">+{events.length - 2} more</button>}
                {view === 'week' && events.length === 0 && <div className="flex h-20 items-center justify-center text-xs text-orbit-muted"><Clock3 className="mr-1 h-3.5 w-3.5" />No events</div>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
