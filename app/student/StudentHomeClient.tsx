'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, Clock3 } from 'lucide-react';
import { useStudent } from '@/contexts/StudentContext';
import { BatchStatusControl } from '@/features/batch-status/components/BatchStatusControl';
import { useBatchStatus } from '@/features/batch-status/hooks/useBatchStatus';
import { useStudentExams } from '@/features/student-exams/hooks/useStudentExams';
import { Badge } from '@/shared/components/ui/Badge';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Spinner } from '@/shared/components/ui/Spinner';

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function StudentHomePage() {
  const { student } = useStudent();
  const { batches, loading: batchesLoading, error: batchesError } = useBatchStatus();
  const { exams, upcoming, available, completed, loading: examsLoading, error: examsError } = useStudentExams();
  const [today] = useState(() => new Date());
  const firstName = student?.full_name?.split(' ')[0] ?? 'Student';
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const loading = batchesLoading || examsLoading;
  const nextExam = [...available, ...upcoming].sort((a, b) => {
    return new Date(a.scheduled_at ?? 0).getTime() - new Date(b.scheduled_at ?? 0).getTime();
  })[0];
  const weekDays = useMemo(() => {
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const dayExams = exams.filter((exam) => exam.scheduled_at && dateKey(new Date(exam.scheduled_at)) === dateKey(date));
      return { date, exams: dayExams };
    });
  }, [today, exams]);
  const recentResults = completed.slice(0, 4);

  return (
    <div className="portal-page student-home space-y-8">
      <header className="portal-page__heading flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink sm:text-4xl">{greeting}, {firstName}</h1>
          <p className="mt-2 text-sm text-orbit-muted">{today.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BatchStatusControl />
          <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/student/calendar"><CalendarDays className="h-4 w-4" />Calendar</Link>
        </div>
      </header>

      {examsError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>Test data could not be loaded. The empty areas below do not mean that you have no tests.</span><Link className="ui-link" href="/student/exams">Open tests</Link></div>}

      {loading ? <div className="grid min-h-44 place-items-center"><Spinner size="lg" /></div> : (
        <>
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
            <Card padding={false}>
              <CardHeader title="Next up" description={nextExam?.scheduled_at ? new Date(nextExam.scheduled_at).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : examsError ? 'Test schedule unavailable' : 'Your upcoming test schedule'} />
              {nextExam ? (
                <div className="px-5 pb-5">
                  <div className="student-next-exam px-6 py-6 text-orbit-on-primary sm:px-7 sm:py-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <Badge variant="sage" size="sm">{available.includes(nextExam) ? 'Ready to start' : 'Scheduled'}</Badge>
                        <h2 className="mt-3 font-display text-2xl font-semibold">{nextExam.title}</h2>
                        <p className="mt-1 text-sm text-orbit-on-primary/75">{[nextExam.batch_name, nextExam.subject].filter(Boolean).join(' · ')}</p>
                      </div>
                      {nextExam.scheduled_at && <div className="student-next-exam__countdown shrink-0 px-1 py-2 text-right"><p className="text-xs text-orbit-on-primary/70">Starts in</p><p className="mt-1 text-2xl font-semibold">{Math.max(0, Math.ceil((new Date(nextExam.scheduled_at).getTime() - today.getTime()) / 3_600_000))}h</p></div>}
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-orbit-on-primary/20 pt-4">
                      <p className="text-sm text-orbit-on-primary/80">{nextExam.duration_minutes} min · {nextExam.total_marks} marks</p>
                      <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/student/exams">{available.includes(nextExam) ? 'See instructions' : 'View tests'} <ArrowRight className="h-4 w-4" /></Link>
                    </div>
                  </div>
                </div>
              ) : <div className="px-5 pb-6 pt-2"><div className="py-7 text-center"><p className="font-medium text-orbit-ink">{examsError ? 'Tests unavailable' : 'No upcoming tests'}</p><p className="mt-1 text-sm text-orbit-muted">{examsError ? 'Open the tests page to retry loading the current list.' : 'When your teacher schedules a test, it will appear here.'}</p></div></div>}
              <div className="border-t border-orbit-line px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div><h3 className="font-semibold text-orbit-ink">This week</h3><p className="text-xs text-orbit-muted">{examsError ? 'Test schedule unavailable' : `${weekDays[0]?.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${weekDays[6]?.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}</p></div>
                  <Link className="ui-link text-sm" href="/student/calendar">Full calendar <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>
                </div>
                <div className="student-week-strip mt-4" aria-label="This week">
                  {weekDays.map(({ date, exams: dayExams }) => {
                    const isToday = dateKey(date) === dateKey(today);
                    return <div className="student-week-strip__day" data-today={isToday} key={dateKey(date)}><span className="student-week-strip__weekday">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</span><time className="student-week-strip__date" dateTime={dateKey(date)}>{date.getDate()}</time><span className="student-week-strip__marker" data-empty={dayExams.length === 0} aria-label={dayExams.length ? `${dayExams.length} test${dayExams.length === 1 ? '' : 's'}` : undefined} /></div>;
                  })}
                </div>
              </div>
            </Card>

            <Card padding={false}>
              <CardHeader title="Upcoming" action={<Link className="ui-link text-sm" href="/student/exams">All tests <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>} />
              {upcoming.length ? <div className="divide-y divide-orbit-line">{upcoming.slice(0, 4).map((exam) => <Link href="/student/exams" className="flex items-center gap-3 px-5 py-4 transition hover:bg-orbit-bg" key={exam.id}><Clock3 className="h-4 w-4 shrink-0 text-orbit-muted" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-orbit-ink">{exam.title}</span><span className="mt-1 block text-xs text-orbit-muted">{exam.scheduled_at ? new Date(exam.scheduled_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Schedule not set'}</span></span></Link>)}</div> : <div className="px-5 py-7 text-sm text-orbit-muted">{examsError ? 'Upcoming tests unavailable.' : 'No upcoming tests yet.'}</div>}
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card padding={false}>
              <CardHeader title="My batches" description={batchesError ? 'Batch data unavailable' : `${batches.length} joined`} />
              {batchesError ? <div role="alert" className="px-5 py-8 text-center"><p className="text-sm font-medium text-orbit-ink">Your batches could not be loaded</p><p className="mt-1 text-sm text-orbit-muted">Open the batch menu above to retry.</p></div> : batches.length ? <div className="divide-y divide-orbit-line">{batches.map((batch) => <div key={batch.id} className="flex items-center gap-3 px-5 py-4"><span aria-hidden="true" className="h-8 w-0.5 shrink-0 bg-orbit-sage" /><div className="min-w-0"><p className="truncate text-sm font-semibold text-orbit-ink">{batch.name}</p><p className="mt-0.5 truncate text-xs text-orbit-muted">{batch.teacherName}{batch.subject ? ` · ${batch.subject}` : ''}</p></div></div>)}</div> : <div className="px-5 py-8 text-center"><p className="text-sm font-medium text-orbit-ink">No batches joined yet</p><p className="mt-1 text-sm text-orbit-muted">Use your teacher’s join code to join a batch.</p></div>}
            </Card>
            <Card padding={false}>
              <CardHeader title="Recent results" action={<Link className="ui-link text-sm" href="/student/results">All results <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>} />
              {recentResults.length ? <div className="divide-y divide-orbit-line">{recentResults.map((exam) => <Link href="/student/results" className="flex items-center gap-3 px-5 py-4 transition hover:bg-orbit-bg" key={exam.id}><CheckCircle2 className="h-4 w-4 shrink-0 text-orbit-sage-ink" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-orbit-ink">{exam.title}</span><span className="mt-1 block text-xs text-orbit-muted">{exam.submission?.submitted_at ? new Date(exam.submission.submitted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : exam.batch_name}</span></span><span className="text-sm font-semibold text-orbit-ink">{exam.submission?.total_score ?? '—'}<span className="ml-1 text-xs font-normal text-orbit-muted">/ {exam.total_marks}</span></span></Link>)}</div> : <div className="px-5 py-8 text-sm text-orbit-muted">{examsError ? 'Results unavailable. Open My results to load them directly.' : 'Completed test results will appear here.'}</div>}
            </Card>
          </div>

          <Card padding={false}>
            <CardHeader title="Keep learning" description="Pick up where you left off" action={<Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/student/materials">Study materials <ArrowRight className="h-4 w-4" /></Link>} />
            <div className="flex items-center gap-3 px-5 pb-5"><BookOpen aria-hidden="true" className="h-4 w-4 shrink-0 text-orbit-pine" /><p className="max-w-xl text-sm text-orbit-muted">Your teachers’ notes, videos, and practice sheets are collected in one place.</p></div>
          </Card>
        </>
      )}
    </div>
  );
}
