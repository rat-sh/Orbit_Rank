'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CalendarDays, CheckCircle2, ClipboardList, Clock3, Plus, Radio, RefreshCw, Users, WalletCards,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/shared/services/supabase-client';
import { useUpcomingExams } from '@/features/upcoming-exams/hooks/useUpcomingExams';
import { useSchedules } from '@/features/calendar-schedule/hooks/useSchedules';
import { useTeacherResults } from '@/features/teacher-results/hooks/useTeacherResults';
import { useBatches } from '@/features/batch-manager/hooks/useBatches';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Spinner } from '@/shared/components/ui/Spinner';

type FeeSummary = {
  plans: Array<{ id: string }>;
  invoices: Array<{ balance_minor: number; currency: string }>;
  ledger: Array<{ entry_type: 'payment' | 'refund' | 'waiver'; amount_minor: number; currency: string; recorded_at: string }>;
};

const currencyMinorDigits = (currency: string) => {
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; }
  catch { return 2; }
};

const formatMinorCurrency = (minor: number, currency: string) => {
  const digits = currencyMinorDigits(currency);
  const amount = minor / (10 ** digits);
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(amount); }
  catch { return `${currency} ${amount.toFixed(digits)}`; }
};

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDate = (date: Date) => date.toLocaleDateString('en-IN', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});

const formatTime = (value: string) => {
  const [hourValue, minuteValue] = value.split(':').map(Number);
  if (!Number.isFinite(hourValue)) return value;
  const date = new Date();
  date.setHours(hourValue, minuteValue || 0, 0, 0);
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
};

export default function TeacherHomePage() {
  const { profile } = useAuth();
  const { exams, loading: examsLoading, error: examsError, refresh: refreshExams } = useUpcomingExams();
  const { schedules, loading: schedulesLoading, error: schedulesError, refresh: refreshSchedules } = useSchedules();
  const { submissions, loading: submissionsLoading, error: submissionsError, refresh: refreshSubmissions } = useTeacherResults();
  const { batches, loading: batchesLoading, error: batchesError, refresh: refreshBatches } = useBatches();
  const [today] = useState(() => new Date());
  const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null);
  const [feeSummaryLoading, setFeeSummaryLoading] = useState(true);
  const [feeSummaryUnavailable, setFeeSummaryUnavailable] = useState(false);
  const firstName = profile?.full_name?.split(' ')[0] ?? 'Teacher';
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const tomorrow = useMemo(() => new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1), [today]);
  const todaySchedules = schedules.filter((schedule) => schedule.schedule_date === dateKey(today))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const tomorrowSchedules = schedules.filter((schedule) => schedule.schedule_date === dateKey(tomorrow))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const nextWeekCount = exams.filter((exam) => {
    if (!exam.scheduled_at) return false;
    const time = new Date(exam.scheduled_at).getTime();
    return time >= today.getTime() && time <= today.getTime() + 7 * 24 * 60 * 60 * 1000;
  }).length;
  const loading = examsLoading || schedulesLoading || submissionsLoading || batchesLoading;
  const hasLoadError = examsError || schedulesError || submissionsError || batchesError;
  const recentSubmissions = submissions.slice(0, 5);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('get_teacher_fee_desk', { p_batch_id: null });
        if (error) throw error;
        if (active) {
          setFeeSummary((data as FeeSummary | null) ?? { plans: [], invoices: [], ledger: [] });
          setFeeSummaryUnavailable(false);
        }
      } catch {
        if (active) setFeeSummaryUnavailable(true);
      } finally {
        if (active) setFeeSummaryLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const weekStart = new Date(today);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const paymentsByCurrency = new Map<string, number>();
  const outstandingByCurrency = new Map<string, number>();
  for (const entry of feeSummary?.ledger ?? []) {
    const recordedAt = new Date(entry.recorded_at);
    if (!Number.isFinite(recordedAt.getTime())) continue;
    if (recordedAt < weekStart || recordedAt >= weekEnd || entry.entry_type === 'waiver') continue;
    const signedAmount = entry.entry_type === 'refund' ? -entry.amount_minor : entry.amount_minor;
    paymentsByCurrency.set(entry.currency, (paymentsByCurrency.get(entry.currency) ?? 0) + signedAmount);
  }
  for (const invoice of feeSummary?.invoices ?? []) {
    if (invoice.balance_minor <= 0) continue;
    outstandingByCurrency.set(invoice.currency, (outstandingByCurrency.get(invoice.currency) ?? 0) + invoice.balance_minor);
  }

  return (
    <div className="portal-page teacher-home space-y-8">
      <header className="portal-page__heading flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-display text-[clamp(2rem,3vw,2.6rem)] font-semibold leading-[1.05] tracking-tight text-orbit-ink">
            {greeting}, {firstName}
          </h1>
          <p className="mt-2 text-[13px] text-orbit-muted">{formatDate(today)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {exams.some((exam) => exam.status === 'active') && <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/teacher/live"><Radio className="h-4 w-4" />Live console</Link>}
          <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/teacher/calendar"><CalendarDays className="h-4 w-4" />Open calendar</Link>
          <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/teacher/batches"><Users className="h-4 w-4" />Add students</Link>
          <Link className="ui-btn ui-btn--primary ui-btn--sm" href="/teacher/exams"><Plus className="h-4 w-4" />New test</Link>
        </div>
      </header>

      {hasLoadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>Some dashboard data could not be loaded. Counts below are shown only for sections that loaded successfully.</span><Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void Promise.all([refreshExams(), refreshSchedules(), refreshSubmissions(), refreshBatches()])}>Retry data</Button></div>}

      {loading ? (
        <div className="grid min-h-44 place-items-center"><Spinner size="lg" /></div>
      ) : (
        <>
          <section className="teacher-overview grid gap-x-8 gap-y-5 md:grid-cols-3" aria-label="Teaching overview">
            <Link href="/teacher/upcoming" className="teacher-metric group">
              <span className="flex items-center justify-between text-sm text-orbit-muted">Tests this week <CalendarDays className="h-4 w-4" /></span>
              <span className="mt-2 block font-display text-3xl font-semibold text-orbit-ink">{examsError ? '—' : nextWeekCount}</span>
              <span className="mt-1 block text-xs text-orbit-muted">Upcoming published tests</span>
            </Link>
            <Link href="/teacher/batches" className="teacher-metric group">
              <span className="flex items-center justify-between text-sm text-orbit-muted">Your batches <Users className="h-4 w-4" /></span>
              <span className="mt-2 block font-display text-3xl font-semibold text-orbit-ink">{batchesError ? '—' : batches.length}</span>
              <span className="mt-1 block text-xs text-orbit-muted">Teaching groups</span>
            </Link>
            <Link href="/teacher/results" className="teacher-metric group">
              <span className="flex items-center justify-between text-sm text-orbit-muted">Recent submissions <ClipboardList className="h-4 w-4" /></span>
              <span className="mt-2 block font-display text-3xl font-semibold text-orbit-ink">{submissionsError ? '—' : submissions.length}</span>
              <span className="mt-1 block text-xs text-orbit-muted">Submitted test attempts</span>
            </Link>
          </section>

          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
            <Card padding={false}>
              <CardHeader title="Today" description={schedulesError ? 'Schedule data unavailable' : `${todaySchedules.length} scheduled item${todaySchedules.length === 1 ? '' : 's'}`} action={<Link className="ui-link text-sm" href="/teacher/calendar">Calendar <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>} />
              <div className="divide-y divide-orbit-line">
                {schedulesError ? <div role="status" className="px-5 py-8 text-sm text-orbit-saf-ink">Schedule data could not be loaded.</div> : todaySchedules.length ? todaySchedules.map((schedule) => (
                  <div className="flex items-center gap-4 px-5 py-4" key={schedule.id}>
                    <div className="min-w-20 text-sm font-medium text-orbit-muted">{formatTime(schedule.start_time)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-orbit-ink">{schedule.subject || schedule.batch_name}</p>
                      <p className="mt-0.5 truncate text-xs text-orbit-muted">{schedule.batch_name} · {schedule.duration}</p>
                    </div>
                    <Badge variant="pine" size="sm">Class</Badge>
                  </div>
                )) : <div className="px-5 py-8 text-sm text-orbit-muted">Nothing scheduled for today.</div>}
              </div>
              <div className="border-t border-orbit-line bg-orbit-bg/60 px-5 py-4">
                <p className="text-xs font-semibold tracking-wide text-orbit-muted">Tomorrow · {tomorrow.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                {tomorrowSchedules.length ? <div className="mt-3 space-y-2">{tomorrowSchedules.slice(0, 2).map((schedule) => <p className="flex items-center gap-2 text-sm text-orbit-ink" key={schedule.id}><Clock3 className="h-4 w-4 text-orbit-muted" />{formatTime(schedule.start_time)} · {schedule.subject || schedule.batch_name}</p>)}</div> : <p className="mt-2 text-sm text-orbit-muted">No classes or tests scheduled.</p>}
              </div>
            </Card>

            <div className="space-y-4">
              <Card padding={false}>
                <CardHeader title="Upcoming tests" action={<Link className="ui-link text-sm" href="/teacher/upcoming">View all <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>} />
                {examsError ? <div role="status" className="px-5 py-8 text-sm text-orbit-saf-ink">Upcoming test data could not be loaded.</div> : exams.length ? <div className="divide-y divide-orbit-line">{exams.slice(0, 4).map((exam) => <Link className="flex items-start justify-between gap-3 px-5 py-4 transition hover:bg-orbit-bg" href="/teacher/upcoming" key={exam.id}><span className="min-w-0"><span className="block truncate text-sm font-medium text-orbit-ink">{exam.title}</span><span className="mt-1 block text-xs text-orbit-muted">{exam.batches?.name ?? exam.subject ?? 'Batch details unavailable'}</span></span><Badge variant={exam.status === 'active' ? 'sage' : 'saf'} size="sm">{exam.status === 'active' ? 'Live' : 'Scheduled'}</Badge></Link>)}</div> : <div className="px-5 py-8 text-sm text-orbit-muted">No upcoming tests yet.</div>}
              </Card>
              <Card padding={false}>
                <CardHeader title="Get started" description="Keep your class moving" />
                <div className="space-y-1 px-4 pb-4">
                  {[
                    { done: null, label: 'Create a test', href: '/teacher/exams' },
                    { done: batchesError ? null : batches.length > 0, label: 'Add students to a batch', href: '/teacher/batches' },
                    { done: schedulesError ? null : schedules.length > 0, label: 'Add a class to your calendar', href: '/teacher/calendar' },
                  ].map((item) => <Link className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-orbit-ink transition hover:bg-orbit-bg" href={item.href} key={item.label}><CheckCircle2 className={`h-4 w-4 ${item.done ? 'text-orbit-sage-ink' : 'text-orbit-muted'}`} />{item.label}{item.done === null && <span className="text-xs text-orbit-muted">Open</span>}<ArrowRight className="ml-auto h-3.5 w-3.5 text-orbit-muted" /></Link>)}
                </div>
              </Card>
              <Card padding={false}>
                <CardHeader title="Fees this week" description="Recorded payments, not invoices" action={<Link className="ui-link text-sm" href="/teacher/fees">Fee Desk <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>} />
                <div className="space-y-4 px-5 pb-5">
                  {feeSummaryLoading ? <div className="flex items-center gap-2 py-2 text-sm text-orbit-muted"><Spinner size="sm" />Loading fee activity</div>
                    : feeSummaryUnavailable ? <p role="status" className="text-sm text-orbit-muted">Fee summary is unavailable. Open Fee Desk to review setup and connection status.</p>
                      : !feeSummary?.plans.length && !feeSummary?.invoices.length ? <p className="text-sm text-orbit-muted">Fee tracking has not been configured yet.</p>
                        : <>
                          <div>
                            <p className="text-xs font-semibold tracking-wide text-orbit-muted">Collected this week</p>
                            {paymentsByCurrency.size ? <div className="mt-2 space-y-1">{Array.from(paymentsByCurrency, ([currency, amount]) => <p className="font-display text-2xl font-semibold text-orbit-ink" key={currency}>{formatMinorCurrency(amount, currency)}</p>)}</div> : <p className="mt-1 text-sm text-orbit-muted">No payments recorded this week.</p>}
                          </div>
                          {outstandingByCurrency.size > 0 && <div className="border-t border-orbit-line pt-3"><p className="text-xs font-semibold tracking-wide text-orbit-muted">Outstanding balances</p><div className="mt-2 space-y-1">{Array.from(outstandingByCurrency, ([currency, amount]) => <p className="text-sm font-medium text-orbit-ink" key={currency}>{formatMinorCurrency(amount, currency)}</p>)}</div></div>}
                        </>}
                  <Link className="ui-btn ui-btn--secondary ui-btn--sm w-full" href="/teacher/fees"><WalletCards className="h-4 w-4" />Open Fee Desk</Link>
                </div>
              </Card>
            </div>
          </div>

          <Card padding={false}>
            <CardHeader title="Recent submissions" description="Latest student attempts across your tests" action={<Link className="ui-btn ui-btn--ghost ui-btn--sm" href="/teacher/results">All results <ArrowRight className="h-4 w-4" /></Link>} />
            {submissionsError ? <div role="status" className="px-5 py-7 text-sm text-orbit-saf-ink">Submission data could not be loaded.</div> : recentSubmissions.length ? <div className="divide-y divide-orbit-line">{recentSubmissions.map((submission) => {
              const user = submission.users as { full_name?: string } | null;
              const exam = submission.exams as { title?: string; total_marks?: number } | null;
              const score = submission.score;
              const total = exam?.total_marks;
              const percent = score !== null && total ? Math.round(score / total * 100) : null;
              const scoreLabel = score !== null && total ? `${score}/${total}${percent === null ? '' : ` (${percent}%)`}` : submission.grading_status === 'pending' ? 'Awaiting grading' : 'Score unavailable';
              return <Link href="/teacher/results" className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 transition hover:bg-orbit-bg" key={submission.id}><span className="min-w-36 flex-1 text-sm font-medium text-orbit-ink">{user?.full_name ?? 'Name unavailable'}</span><span className="min-w-40 flex-1 text-sm text-orbit-muted">{exam?.title ?? 'Test details unavailable'}</span><span className="text-sm font-semibold text-orbit-ink">{scoreLabel}</span></Link>;
            })}</div> : <div className="px-5 py-7 text-sm text-orbit-muted">No submissions to show yet.</div>}
          </Card>
        </>
      )}
    </div>
  );
}
