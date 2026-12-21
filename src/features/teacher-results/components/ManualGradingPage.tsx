'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, GraduationCap, MessageSquareText, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Input } from '@/shared/components/ui/Input';
import { Spinner } from '@/shared/components/ui/Spinner';
import { fetchManualGradingQueue, fetchTeacherExams, saveManualGrade, type ManualGradingItem } from '../services/teacher-results.service';

type TeacherExam = Awaited<ReturnType<typeof fetchTeacherExams>>[number];
type GradingTab = 'pending' | 'graded';

const itemKey = (item: ManualGradingItem) => `${item.submission_id}:${item.question_id}`;

export function ManualGradingPage() {
  const { user } = useAuth();
  const [exams, setExams] = useState<TeacherExam[]>([]);
  const [examId, setExamId] = useState('');
  const [queue, setQueue] = useState<ManualGradingItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [tab, setTab] = useState<GradingTab>('pending');
  const [selectedKey, setSelectedKey] = useState('');
  const [loadingExams, setLoadingExams] = useState(true);
  const [examLoadError, setExamLoadError] = useState(false);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionRationale, setSuggestionRationale] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!user) {
        setLoadingExams(false);
        return;
      }
      setLoadingExams(true);
      setExamLoadError(false);
      setExams([]);
      void fetchTeacherExams().then((rows) => {
        if (cancelled) return;
        const manualExams = rows.filter((exam) => exam.manual_grading_required);
        setExams(manualExams);
        if (manualExams.length) setExamId(manualExams[0].id);
      }).catch(() => {
        if (!cancelled) setExamLoadError(true);
      }).finally(() => {
        if (!cancelled) setLoadingExams(false);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [reloadKey, user]);

  const refreshQueue = useCallback(async () => {
    if (!examId) return;
    setLoadingQueue(true);
    setQueueError(false);
    try {
      setQueue(await fetchManualGradingQueue(examId, true));
    } catch {
      setQueueError(true);
      toast.error('Could not load written answers for grading.');
    } finally {
      setLoadingQueue(false);
    }
  }, [examId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void refreshQueue(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [refreshQueue]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSuggestionRationale(''), 0);
    return () => window.clearTimeout(timer);
  }, [selectedKey, tab, examId]);

  const pending = useMemo(() => queue.filter((item) => !item.manual_graded_at), [queue]);
  const graded = useMemo(() => queue.filter((item) => Boolean(item.manual_graded_at)), [queue]);
  const visibleItems = tab === 'pending' ? pending : graded;
  const activeItem = visibleItems.find((item) => itemKey(item) === selectedKey) ?? visibleItems[0] ?? null;
  const activeIndex = activeItem ? visibleItems.findIndex((item) => itemKey(item) === itemKey(activeItem)) : -1;
  const draft = activeItem ? drafts[itemKey(activeItem)] : undefined;
  const marks = draft?.marks ?? (activeItem?.manual_marks_awarded === null || !activeItem ? '' : String(activeItem.manual_marks_awarded));
  const feedback = draft?.feedback ?? activeItem?.manual_feedback ?? '';
  const updateDraft = (patch: Partial<{ marks: string; feedback: string }>) => {
    if (!activeItem) return;
    const key = itemKey(activeItem);
    setDrafts((current) => ({
      ...current,
      [key]: {
        marks: patch.marks ?? drafts[key]?.marks ?? (activeItem.manual_marks_awarded === null ? '' : String(activeItem.manual_marks_awarded)),
        feedback: patch.feedback ?? drafts[key]?.feedback ?? activeItem.manual_feedback ?? '',
      },
    }));
  };

  const choose = (item: ManualGradingItem) => setSelectedKey(itemKey(item));
  const requestSuggestion = async () => {
    if (!activeItem) return;
    setSuggesting(true);
    setSuggestionRationale('');
    try {
      const response = await fetch('/api/teacher/grading-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: activeItem.submission_id, questionId: activeItem.question_id }),
      });
      const result = await response.json() as { marks?: number; feedback?: string; rationale?: string; error?: string };
      if (!response.ok || typeof result.marks !== 'number') throw new Error(result.error ?? 'Could not create a grading suggestion.');
      updateDraft({ marks: String(result.marks), feedback: result.feedback ?? '' });
      setSuggestionRationale(result.rationale ?? '');
      toast.success('Draft suggestion added. Review it before saving.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create a grading suggestion.');
    } finally {
      setSuggesting(false);
    }
  };
  const move = (offset: -1 | 1) => {
    if (!visibleItems.length) return;
    const nextIndex = Math.max(0, Math.min(visibleItems.length - 1, activeIndex + offset));
    setSelectedKey(itemKey(visibleItems[nextIndex]));
  };

  const save = async (andNext: boolean) => {
    if (!activeItem) return;
    const parsedMarks = Number(marks);
    if (marks.trim() === '' || !Number.isFinite(parsedMarks) || parsedMarks < 0 || parsedMarks > activeItem.max_marks) {
      toast.error(`Enter a mark from 0 to ${activeItem.max_marks}.`);
      return;
    }
    const nextItem = andNext
      ? pending.find((item, index) => index > pending.findIndex((row) => itemKey(row) === itemKey(activeItem)))
        ?? pending.find((item) => itemKey(item) !== itemKey(activeItem))
      : null;
    setSaving(true);
    let gradeSaved = false;
    try {
      await saveManualGrade({
        submissionId: activeItem.submission_id,
        questionId: activeItem.question_id,
        marks: parsedMarks,
        feedback,
      });
      gradeSaved = true;
      toast.success('Grade saved.');
      const refreshed = await fetchManualGradingQueue(examId, true);
      setQueueError(false);
      setQueue(refreshed);
      setDrafts((current) => {
        const nextDrafts = { ...current };
        delete nextDrafts[itemKey(activeItem)];
        return nextDrafts;
      });
      if (andNext) {
        setSelectedKey(nextItem ? itemKey(nextItem) : '');
        if (!nextItem) setTab('graded');
      } else {
        const currentStillVisible = refreshed.some((item) => itemKey(item) === itemKey(activeItem) && (tab === 'graded' ? Boolean(item.manual_graded_at) : !item.manual_graded_at));
        const nextPending = refreshed.find((item) => !item.manual_graded_at);
        if (currentStillVisible) setSelectedKey(itemKey(activeItem));
        else if (nextPending) setSelectedKey(itemKey(nextPending));
        else { setSelectedKey(''); setTab('graded'); }
      }
    } catch (error) {
      if (gradeSaved) {
        setQueueError(true);
        toast.error('Grade saved, but the grading queue could not be refreshed.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Could not save this grade.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loadingExams) return <div className="grid min-h-64 place-items-center"><Spinner size="lg" /></div>;
  if (examLoadError) return <div className="space-y-5"><Link href="/teacher/results" className="ui-link text-sm"><ArrowLeft className="mr-1 inline h-4 w-4" />Results</Link><EmptyState icon={GraduationCap} title="Grading tests unavailable" description="The tests required for manual grading could not be loaded." action={<Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button>} /></div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><Link href="/teacher/results" className="ui-link text-sm"><ArrowLeft className="mr-1 inline h-4 w-4" />Results</Link><h1 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Manual grading</h1><p className="mt-1 text-sm text-orbit-muted">Review written responses and assign marks before you release results.</p></div>
        <Badge variant={pending.length ? 'clay' : 'sage'}>{pending.length} to grade</Badge>
      </header>

      {!exams.length ? <EmptyState icon={GraduationCap} title="No written answers need teacher grading" description="When creating a test, turn on “Teacher grades written answers” to review theoretical responses here." action={<Link className="ui-btn ui-btn--primary" href="/teacher/exams">Create a test</Link>} /> : <>
        <div className="max-w-xl"><label className="ui-field__label" htmlFor="grading-exam">Test</label><select id="grading-exam" value={examId} onChange={(event) => { setExamId(event.target.value); setSelectedKey(''); }} className="ui-input">{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}</select></div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(260px,0.75fr)_minmax(0,1.5fr)]">
          <Card padding={false}>
            <div className="flex items-center gap-2 border-b border-orbit-line px-4 py-3">
              <button type="button" onClick={() => { setTab('pending'); setSelectedKey(''); }} className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'pending' ? 'bg-orbit-pine-bg text-orbit-pine-ink' : 'text-orbit-muted hover:bg-orbit-bg'}`}>To grade · {pending.length}</button>
              <button type="button" onClick={() => { setTab('graded'); setSelectedKey(''); }} className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'graded' ? 'bg-orbit-pine-bg text-orbit-pine-ink' : 'text-orbit-muted hover:bg-orbit-bg'}`}>Graded · {graded.length}</button>
            </div>
            {loadingQueue ? <div className="grid min-h-48 place-items-center"><Spinner /></div> : queueError ? <EmptyState icon={GraduationCap} title="Grading queue unavailable" description="The answer queue could not be read. An empty list would not mean grading is complete." action={<Button variant="secondary" size="sm" onClick={() => void refreshQueue()}>Retry</Button>} /> : visibleItems.length ? <ul className="max-h-[70vh] divide-y divide-orbit-line overflow-y-auto">{visibleItems.map((item) => {
              const active = activeItem && itemKey(activeItem) === itemKey(item);
              return <li key={itemKey(item)}><button type="button" onClick={() => choose(item)} className={`w-full px-4 py-3 text-left transition ${active ? 'bg-orbit-pine-bg' : 'hover:bg-orbit-bg'}`}>
                <span className="flex items-center justify-between gap-3"><span className="truncate text-sm font-semibold text-orbit-ink">{item.student_name}</span><span className="shrink-0 text-xs text-orbit-muted">Q{item.question_order + 1}</span></span>
                <span className="mt-1 block truncate text-xs text-orbit-muted">{item.question_text}</span>
                <span className="mt-2 flex items-center justify-between"><Badge variant={item.manual_graded_at ? 'sage' : 'clay'}>{item.manual_graded_at ? item.manual_marks_awarded === null ? 'Score unavailable' : `${item.manual_marks_awarded} / ${item.max_marks}` : 'Pending'}</Badge>{item.manual_graded_at && <Check className="h-4 w-4 text-orbit-sage-ink" />}</span>
              </button></li>;
            })}</ul> : <div className="px-4 py-10"><EmptyState icon={tab === 'pending' ? GraduationCap : Check} title={tab === 'pending' ? 'All caught up' : 'No graded answers yet'} description={tab === 'pending' ? 'Every submitted written response for this test has been reviewed.' : 'Saved manual grades will appear in this list.'} /></div>}
          </Card>

          {loadingQueue ? <Card><div className="grid min-h-72 place-items-center"><Spinner /></div></Card> : queueError ? <Card><p role="alert" className="text-sm text-orbit-saf-ink">Written response details are unavailable until the queue refresh succeeds.</p></Card> : activeItem ? <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-semibold uppercase tracking-wide text-orbit-muted">Question {activeItem.question_order + 1} · {activeItem.max_marks} marks</p><h2 className="mt-2 font-display text-xl font-semibold text-orbit-ink">{activeItem.question_text}</h2><p className="mt-2 text-sm text-orbit-muted">{activeItem.student_name} · {activeItem.exam_title}</p></div>
              <Badge variant={activeItem.manual_graded_at ? 'sage' : 'clay'}>{activeItem.manual_graded_at ? 'Saved grade' : 'Awaiting grade'}</Badge>
            </div>

            <section className="mt-5 border-t border-orbit-line pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-orbit-muted">Student response</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-orbit-ink">{activeItem.student_answer?.trim() || 'No written response was submitted.'}</p></section>
            <section className="mt-4 border-t border-orbit-line pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-orbit-sage-ink">Answer key / model answer</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-orbit-ink">{activeItem.correct_answer?.trim() || 'No model answer was saved for this question.'}</p></section>

            <div className="mt-5 grid gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
              <Input label="Marks awarded" type="number" min={0} max={activeItem.max_marks} step="0.25" value={marks} onChange={(event) => updateDraft({ marks: event.target.value })} hint={`Enter 0–${activeItem.max_marks}`} />
              <div className="ui-field"><label className="ui-field__label" htmlFor="manual-feedback"><MessageSquareText className="mr-1 inline h-4 w-4" />Feedback to student <span className="font-normal text-orbit-muted">(optional)</span></label><textarea id="manual-feedback" value={feedback} onChange={(event) => updateDraft({ feedback: event.target.value })} maxLength={3000} rows={3} className="ui-input min-h-24 resize-y" placeholder="Add feedback the student can see after results are released." /><p className="ui-field__hint">{feedback.length} / 3000</p></div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="secondary" size="sm" onClick={() => void requestSuggestion()} loading={suggesting} disabled={saving} icon={<Sparkles className="h-4 w-4" />}>Suggest a draft grade</Button>
              <p className="text-xs text-orbit-muted">AI suggestions are provisional and never saved unless you choose a grade action.</p>
            </div>
            {suggestionRationale && <p className="mt-3 rounded-md bg-orbit-bg px-3 py-2 text-xs text-orbit-muted"><span className="font-semibold text-orbit-ink">Suggestion rationale:</span> {suggestionRationale}</p>}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-orbit-line pt-4">
              <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => move(-1)} disabled={activeIndex <= 0} aria-label="Previous answer"><ChevronLeft className="h-4 w-4" /></Button><Button variant="secondary" size="sm" onClick={() => move(1)} disabled={activeIndex < 0 || activeIndex >= visibleItems.length - 1} aria-label="Next answer"><ChevronRight className="h-4 w-4" /></Button><span className="self-center text-xs text-orbit-muted">{activeIndex + 1} of {visibleItems.length}</span></div>
              <div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" onClick={() => { setTab('pending'); const next = pending.find((item) => itemKey(item) !== itemKey(activeItem)); setSelectedKey(next ? itemKey(next) : ''); }}>Skip</Button><Button variant="secondary" onClick={() => void save(false)} loading={saving}>Save grade</Button><Button onClick={() => void save(true)} loading={saving}>{pending.length <= 1 ? 'Save and finish' : 'Save and next'}</Button></div>
            </div>
          </Card> : <Card><EmptyState icon={GraduationCap} title="Choose an answer" description="Select a student response from the queue to begin grading." /></Card>}
        </div>
        <p className="text-xs text-orbit-muted">Marks and feedback are saved with an audit record. Scores remain hidden from students until all written responses are graded and you release this test’s results.</p>
      </>}
    </div>
  );
}
