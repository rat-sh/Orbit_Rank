'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Clock3, Copy, Radio, RefreshCw, Square, Timer, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Spinner } from '@/shared/components/ui/Spinner';
import { endLiveExam, extendLiveExam, fetchLiveExams, fetchLiveRoster, type LiveExamChoice, type LiveExamStudent } from '../services/live-exam-console.service';

type StatusTab = 'all' | 'answering' | 'submitted' | 'not_joined';

const statusLabel: Record<LiveExamStudent['student_status'], string> = {
  answering: 'Answering', submitted: 'Submitted', connection_lost: 'Connection lost', not_joined: 'Not joined',
};

const statusTone: Record<LiveExamStudent['student_status'], 'sage' | 'pine' | 'saf' | 'clay'> = {
  answering: 'sage', submitted: 'pine', connection_lost: 'saf', not_joined: 'clay',
};

const timeLeft = (deadline: string | null) => {
  if (!deadline) return '—';
  const seconds = Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function TeacherLiveConsolePage() {
  const [exams, setExams] = useState<LiveExamChoice[]>([]);
  const [examId, setExamId] = useState('');
  const [roster, setRoster] = useState<LiveExamStudent[]>([]);
  const [tab, setTab] = useState<StatusTab>('all');
  const [search, setSearch] = useState('');
  const [extension, setExtension] = useState(10);
  const [loadingExams, setLoadingExams] = useState(true);
  const [examLoadError, setExamLoadError] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterError, setRosterError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [extending, setExtending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoadingExams(true);
      setExamLoadError(false);
      void fetchLiveExams().then((rows) => {
        if (cancelled) return;
        setExams(rows);
        setExamId(rows.find((exam) => exam.status === 'active')?.id ?? rows[0]?.id ?? '');
      }).catch(() => {
        if (!cancelled) setExamLoadError(true);
      }).finally(() => {
        if (!cancelled) setLoadingExams(false);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [reloadKey]);

  const selectedExam = exams.find((exam) => exam.id === examId) ?? null;

  const refreshRoster = useCallback(async (quiet = false) => {
    if (!examId) {
      setRoster([]);
      setRosterError(false);
      return;
    }
    if (quiet) setRefreshing(true); else setLoadingRoster(true);
    if (!quiet) setRosterError(false);
    try {
      setRoster(await fetchLiveRoster(examId));
    } catch {
      setRosterError(true);
      toast.error('Live roster could not be refreshed.');
    } finally {
      setLoadingRoster(false);
      setRefreshing(false);
    }
  }, [examId]);

  useEffect(() => {
    if (!examId) return;
    const initial = window.setTimeout(() => { void refreshRoster(); }, 0);
    const interval = window.setInterval(() => { void refreshRoster(true); }, 15_000);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, [examId, refreshRoster]);

  const counts = useMemo(() => ({
    joined: roster.filter((student) => student.submission_id !== null).length,
    answering: roster.filter((student) => student.student_status === 'answering').length,
    submitted: roster.filter((student) => student.student_status === 'submitted').length,
    notJoined: roster.filter((student) => student.student_status === 'not_joined').length,
  }), [roster]);
  const filtered = useMemo(() => roster.filter((student) => {
    const matchesTab = tab === 'all'
      || (tab === 'not_joined' ? student.student_status === 'not_joined' : student.student_status === tab);
    return matchesTab && student.student_name.toLowerCase().includes(search.trim().toLowerCase());
  }), [roster, search, tab]);
  const signals = roster.filter((student) => student.tab_switch_count > 0).sort((a, b) => b.tab_switch_count - a.tab_switch_count);

  const copyKey = async () => {
    if (!selectedExam?.exam_key) return;
    try { await navigator.clipboard.writeText(selectedExam.exam_key); toast.success('Join key copied.'); }
    catch { toast.error('Could not copy the join key.'); }
  };

  const extendTime = async () => {
    if (!selectedExam || selectedExam.status !== 'active') return;
    setExtending(true);
    try {
      const count = await extendLiveExam(selectedExam.id, extension);
      toast.success(`Added ${extension} minutes for ${count} active ${count === 1 ? 'student' : 'students'}.`);
      await refreshRoster(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not extend the test.');
    } finally { setExtending(false); }
  };

  const endTest = async () => {
    if (!selectedExam) return;
    setEnding(true);
    try {
      const count = await endLiveExam(selectedExam.id);
      toast.success(`Test ended. Finalized ${count} active ${count === 1 ? 'attempt' : 'attempts'}.`);
      setConfirmEnd(false);
      const refreshedExams = await fetchLiveExams();
      setExams(refreshedExams);
      setExamId(refreshedExams.find((exam) => exam.status === 'active')?.id ?? refreshedExams[0]?.id ?? '');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not end the test.');
    } finally { setEnding(false); }
  };

  if (loadingExams) return <div className="grid min-h-64 place-items-center"><Spinner size="lg" /></div>;
  if (examLoadError) return <div className="space-y-5"><Link href="/teacher" className="ui-link text-sm"><ArrowLeft className="mr-1 inline h-4 w-4" />Home</Link><EmptyState icon={Radio} title="Live tests unavailable" description="Published test data could not be loaded. This is not an empty live roster." action={<Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>} /></div>;
  if (!exams.length) return <div className="space-y-5"><Link href="/teacher" className="ui-link text-sm"><ArrowLeft className="mr-1 inline h-4 w-4" />Home</Link><EmptyState icon={Radio} title="No live tests yet" description="Publish a test for one of your batches to monitor student progress here." action={<Link className="ui-btn ui-btn--primary" href="/teacher/exams">Open tests</Link>} /></div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm text-orbit-muted">Teacher workspace</p><h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Live exam console</h1><p className="mt-1 text-sm text-orbit-muted">Roster and answer progress refresh every 15 seconds.</p></div>
        <div className="flex items-center gap-2"><Badge variant={selectedExam?.status === 'active' ? 'sage' : 'saf'}><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current" />{selectedExam?.status === 'active' ? 'Live' : 'Scheduled'}</Badge><Button variant="secondary" size="sm" onClick={() => void refreshRoster(true)} loading={refreshing} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button></div>
      </header>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.5fr)]">
        <div><label className="ui-field__label" htmlFor="live-exam-choice">Published test</label><select id="live-exam-choice" value={examId} onChange={(event) => { setExamId(event.target.value); setTab('all'); }} className="ui-input">{exams.map((exam) => <option value={exam.id} key={exam.id}>{exam.title} · {exam.status === 'active' ? 'Live' : 'Scheduled'}</option>)}</select></div>
        <Card padding={false}><div className="flex h-full items-center justify-between gap-3 px-4 py-3"><div><p className="text-xs font-semibold tracking-wide text-orbit-muted">Join key</p><p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-orbit-ink">{selectedExam?.exam_key ?? 'Not set'}</p></div><Button variant="secondary" size="sm" aria-label="Copy join key" disabled={!selectedExam?.exam_key} onClick={() => void copyKey()} icon={<Copy className="h-4 w-4" />} /></div></Card>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Live test overview">
        {[
          { label: 'Joined', value: `${counts.joined} / ${roster.length}`, detail: `${counts.notJoined} not joined yet`, icon: Users },
          { label: 'Answering', value: counts.answering, detail: 'Active in the last 90 seconds', icon: Radio },
          { label: 'Submitted', value: counts.submitted, detail: 'Finished attempts', icon: Square },
          { label: 'Tab-switch signals', value: signals.reduce((sum, student) => sum + student.tab_switch_count, 0), detail: 'Signals only, not proof of misconduct', icon: AlertTriangle },
        ].map((stat) => <Card key={stat.label}><div className="flex items-center justify-between text-sm text-orbit-muted"><span>{stat.label}</span><stat.icon className="h-4 w-4" /></div><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{loadingRoster || rosterError ? '—' : stat.value}</p><p className="mt-1 text-xs text-orbit-muted">{rosterError ? 'Roster data unavailable' : stat.detail}</p></Card>)}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.7fr)]">
        <Card padding={false}>
          <CardHeader title="Students" description={rosterError ? 'Live roster unavailable' : `${filtered.length} of ${roster.length} enrolled students`} />
          <div className="grid gap-3 px-5 pb-4 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.7fr)]">
            <label className="sr-only" htmlFor="live-search">Search students</label><input id="live-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search students" className="ui-input" />
            <label className="sr-only" htmlFor="live-filter">Filter status</label><select id="live-filter" value={tab} onChange={(event) => setTab(event.target.value as StatusTab)} className="ui-input"><option value="all">All students</option><option value="answering">Answering</option><option value="submitted">Submitted</option><option value="not_joined">Not joined</option></select>
          </div>
          {loadingRoster ? <div className="grid min-h-52 place-items-center"><Spinner /></div> : rosterError ? <EmptyState icon={Users} title="Live roster unavailable" description="The roster refresh failed, so no student statuses are shown as current." action={<Button variant="secondary" size="sm" onClick={() => void refreshRoster()}>Retry</Button>} /> : filtered.length ? <div className="overflow-x-auto"><table className="ui-table min-w-0" aria-label="Live student progress"><thead><tr><th scope="col">Student</th><th scope="col">Status</th><th scope="col">Answers</th><th scope="col">Time left</th><th scope="col">Signals</th></tr></thead><tbody>{filtered.map((student) => <tr key={student.student_id}>
            <td className="font-medium text-orbit-ink">{student.student_name}<span className="mt-0.5 block text-xs font-normal text-orbit-muted">{student.last_seen_at ? `Last active ${new Date(student.last_seen_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'Not started'}</span></td>
            <td><Badge variant={statusTone[student.student_status]}>{statusLabel[student.student_status]}</Badge></td>
            <td>{student.submission_id ? <div className="min-w-32"><div className="flex items-center justify-between text-xs"><span>{student.answered_count} / {student.question_count}</span><span>{student.question_count ? Math.round(student.answered_count / student.question_count * 100) : 0}%</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-orbit-bg"><div className="h-full rounded-full bg-orbit-pine" style={{ width: `${student.question_count ? Math.min(100, student.answered_count / student.question_count * 100) : 0}%` }} /></div></div> : <span className="text-sm text-orbit-muted">—</span>}</td>
            <td><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-orbit-muted" />{student.submission_id && !student.submitted_at ? timeLeft(student.server_end_time) : '—'}</span></td>
            <td>{student.tab_switch_count > 0 ? <Badge variant="saf">{student.tab_switch_count} switch{student.tab_switch_count === 1 ? '' : 'es'}</Badge> : <span className="text-sm text-orbit-muted">—</span>}</td>
          </tr>)}</tbody></table></div> : <div className="px-5 pb-5"><EmptyState icon={Users} title="No students match this filter" description="Try another status or clear the search." /></div>}
        </Card>

        <div className="space-y-4">
          <Card padding={false}>
            <CardHeader title="Test controls" description="Actions apply to active student attempts." />
            <div className="space-y-3 px-5 pb-5">
              <div className="grid grid-cols-[1fr_auto] gap-2"><label className="ui-field"><span className="ui-field__label">Add time to active attempts</span><select className="ui-input" value={extension} onChange={(event) => setExtension(Number(event.target.value))}><option value={5}>5 minutes</option><option value={10}>10 minutes</option><option value={15}>15 minutes</option><option value={30}>30 minutes</option></select></label><Button className="self-end" variant="secondary" onClick={() => void extendTime()} disabled={rosterError || selectedExam?.status !== 'active' || counts.answering + roster.filter((student) => student.student_status === 'connection_lost').length === 0} loading={extending} icon={<Timer className="h-4 w-4" />}>Extend</Button></div>
              <p className="text-xs text-orbit-muted">This updates the server timer for every submitted, unfinished attempt. Students who have already submitted are unchanged.</p>
              <Button variant="danger" className="w-full" onClick={() => setConfirmEnd(true)} disabled={selectedExam?.status !== 'active'} icon={<Square className="h-4 w-4" />}>End test now</Button>
            </div>
          </Card>
          <Card>
            <CardHeader title="Integrity signals" description="Tab switches are context for review, not proof of misconduct. Orbit does not use camera or microphone monitoring." />
            {rosterError ? <p role="status" className="mt-3 text-sm text-orbit-saf-ink">Signal data unavailable until the roster refresh succeeds.</p> : signals.length ? <ul className="mt-3 divide-y divide-orbit-line">{signals.slice(0, 8).map((student) => <li key={student.student_id} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="truncate text-orbit-ink">{student.student_name}</span><Badge variant="saf">{student.tab_switch_count} switch{student.tab_switch_count === 1 ? '' : 'es'}</Badge></li>)}</ul> : <p className="mt-3 text-sm text-orbit-muted">No tab-switch signals recorded for this test.</p>}
          </Card>
          <Card tone="tint"><p className="text-xs font-semibold tracking-wide text-orbit-muted">Next step</p><p className="mt-1 text-sm text-orbit-ink">After the test ends, review scores and written answers from the Results workspace.</p><Link className="ui-link mt-2 inline-flex text-sm" href="/teacher/results">Open results</Link></Card>
        </div>
      </div>

      {confirmEnd && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmEnd(false); }}><section className="ui-card--dialog w-full max-w-md p-6" role="dialog" aria-modal="true" aria-labelledby="end-test-title"><h2 id="end-test-title" className="font-display text-xl font-semibold text-orbit-ink">End this test for everyone?</h2><p className="mt-2 text-sm leading-6 text-orbit-muted">Unsubmitted attempts will be finalized now. This cannot be undone. Written answers still remain private until they are graded and results are released.</p><div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirmEnd(false)}>Keep test live</Button><Button variant="danger" onClick={() => void endTest()} loading={ending}>End test</Button></div></section></div>}
    </div>
  );
}
