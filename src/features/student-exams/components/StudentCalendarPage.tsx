'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { useStudentExams } from '@/features/student-exams/hooks/useStudentExams';
import type { StudentExamRow } from '@/features/student-exams/types/student-exams.types';
import { Badge } from '@/shared/components/ui/Badge';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Spinner } from '@/shared/components/ui/Spinner';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Button } from '@/shared/components/ui/Button';
import { toLocalDateString } from '@/shared/utils/date.utils';

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
};

const mondayStart = (date: Date) => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
};

const examTime = (exam: StudentExamRow) => exam.scheduled_at
  ? new Date(exam.scheduled_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  : 'Time not set';

export function StudentCalendarPage() {
  const { exams, loading, error, refresh } = useStudentExams();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(toLocalDateString());
  const [activeExam, setActiveExam] = useState<StudentExamRow | null>(null);
  const selected = new Date(selectedDate + 'T12:00:00');

  const days = view === 'week'
    ? Array.from({ length: 7 }, (_, index) => {
      const date = mondayStart(currentDate);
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

  const dateExams = (date: Date) => exams
    .filter((exam) => exam.scheduled_at && dateKey(new Date(exam.scheduled_at)) === dateKey(date))
    .sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''));
  const selectedExams = dateExams(selected);
  const periodTitle = view === 'month'
    ? currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : mondayStart(currentDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ' – ' + (() => {
      const last = mondayStart(currentDate);
      last.setDate(last.getDate() + 6);
      return last.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    })();

  const move = (delta: number) => {
    const next = new Date(currentDate);
    if (view === 'month') next.setMonth(next.getMonth() + delta);
    else next.setDate(next.getDate() + delta * 7);
    setCurrentDate(next);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Calendar</h1>
          <p className="mt-1 text-sm text-orbit-muted">{periodTitle} · Tests from your batches</p>
        </div>
        <span className="text-xs text-orbit-muted">Published tests only</span>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Calendar view"
          options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]}
          value={view}
          onChange={setView}
        />
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-orbit-muted"><span className="h-2 w-2 rounded-full bg-orbit-saf" />Test</span>
          <button type="button" onClick={() => { const today = new Date(); setCurrentDate(today); setSelectedDate(toLocalDateString(today)); setActiveExam(null); }} className="ui-btn ui-btn--secondary ui-btn--sm">Today</button>
          <button type="button" onClick={() => move(-1)} className="ui-icon-button" aria-label={view === 'month' ? 'Previous month' : 'Previous week'}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => move(1)} className="ui-icon-button" aria-label={view === 'month' ? 'Next month' : 'Next week'}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      {loading ? <div className="grid min-h-48 place-items-center"><Spinner size="lg" /></div> : error ? (
        <EmptyState
          icon={Clock3}
          title="Calendar unavailable"
          description="Your test schedule could not be loaded, so no dates are shown as empty."
          action={<Button variant="secondary" size="sm" onClick={() => void refresh()}>Retry</Button>}
        />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="ui-card overflow-hidden" aria-label={view === 'month' ? 'Month calendar' : 'Week calendar'}>
            <div className="border-b border-orbit-line px-4 py-3"><h2 className="font-display text-lg font-semibold text-orbit-ink">{periodTitle}</h2></div>
            <div className="grid grid-cols-7">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="border-b border-orbit-line bg-orbit-bg/60 px-1 py-2 text-center text-xs font-semibold tracking-wide text-orbit-muted">{day}</div>)}
              {days.map((date) => {
                const key = dateKey(date);
                const isSelected = key === selectedDate;
                const isToday = key === dateKey(new Date());
                const outOfMonth = date.getMonth() !== currentDate.getMonth();
                const events = dateExams(date);
                return (
                  <div key={key} className={'min-w-0 border-b border-r border-orbit-line p-1.5 sm:p-2 ' + (view === 'week' ? 'min-h-44' : 'min-h-20 ') + (outOfMonth && view === 'month' ? 'opacity-40' : '') + (isSelected ? ' bg-orbit-pine-bg/50' : ' bg-orbit-surface')}>
                    <button type="button" aria-pressed={isSelected} onClick={() => { setSelectedDate(key); setCurrentDate(new Date(date)); setActiveExam(null); }} className={'grid h-7 min-w-7 place-items-center rounded-full px-1 text-xs font-medium ' + (isSelected ? 'bg-orbit-pine text-orbit-on-primary' : isToday ? 'border border-orbit-pine text-orbit-pine' : 'text-orbit-ink hover:bg-orbit-bg')}>{date.getDate()}</button>
                    <div className="mt-1 space-y-1">
                      {events.slice(0, view === 'month' ? 2 : 8).map((exam) => <button key={exam.id} type="button" onClick={() => { setSelectedDate(key); setActiveExam(exam); }} className="block w-full truncate rounded-md bg-orbit-saf-bg px-1.5 py-1 text-left text-xs leading-tight text-orbit-saf-ink hover:ring-1 hover:ring-orbit-saf" title={exam.title}>{view === 'week' ? examTime(exam) + ' · ' : ''}{exam.title}</button>)}
                      {view === 'month' && events.length > 2 && <button type="button" onClick={() => setSelectedDate(key)} className="px-1 text-xs text-orbit-muted">+{events.length - 2} more</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <Card padding={false}>
            <CardHeader title={activeExam?.title ?? 'Selected day'} description={selected.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} />
            {activeExam ? (
              <div className="space-y-3 px-5 pb-5">
                <Badge variant={activeExam.status === 'active' ? 'sage' : 'saf'}>{activeExam.status === 'active' ? 'Ready to start' : 'Scheduled'}</Badge>
                <p className="flex items-center gap-2 text-sm text-orbit-muted"><Clock3 className="h-4 w-4" />{examTime(activeExam)} · {activeExam.duration_minutes} min</p>
                <p className="text-sm text-orbit-muted">{[activeExam.batch_name, activeExam.subject].filter(Boolean).join(' · ')}</p>
                <Link className="ui-btn ui-btn--primary ui-btn--sm" href={`/student/exams/${activeExam.id}/take`}>Open test</Link>
              </div>
            ) : selectedExams.length ? (
              <div className="divide-y divide-orbit-line">{selectedExams.map((exam) => <button type="button" key={exam.id} onClick={() => setActiveExam(exam)} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-orbit-bg"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-orbit-muted" /><span className="min-w-0"><span className="block truncate text-sm font-medium text-orbit-ink">{exam.title}</span><span className="mt-1 block text-xs text-orbit-muted">{examTime(exam)} · {exam.duration_minutes} min</span></span></button>)}</div>
            ) : <p className="px-5 pb-5 text-sm text-orbit-muted">{exams.length ? 'No tests scheduled for this date.' : 'Your test schedule will appear here when a teacher publishes one.'}</p>}
          </Card>
        </div>
      )}
    </div>
  );
}
