'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, RefreshCw, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from '@/shared/services/supabase-client';
import { useStudent } from '@/contexts/StudentContext';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Spinner } from '@/shared/components/ui/Spinner';

interface ResultRow { submission_id: string; exam_id: string; exam_title: string; batch_name: string | null; total_score: number | null; total_marks: number; started_at: string; submitted_at: string; percentage: number | null; }
interface ReviewAnswer { question_id: string; question_text: string; question_type: string; correct_answer: string | null; student_answer: string | null; is_correct: boolean | null; marks_awarded: number | null; max_marks: number; teacher_feedback?: string | null; }
interface PerformanceCoaching { summary: string; strengths: string[]; focus_areas: Array<{ topic: string; evidence: string; action: string }>; next_steps: string[]; }

export function StudentResultsPage() {
  const { student } = useStudent();
  const [submissions, setSubmissions] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [releaseViewsUnavailable, setReleaseViewsUnavailable] = useState(false);
  const [selected, setSelected] = useState<ResultRow | null>(null);
  const [answers, setAnswers] = useState<ReviewAnswer[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState(false);
  const [coaching, setCoaching] = useState<PerformanceCoaching | null>(null);
  const [coachingLoading, setCoachingLoading] = useState(false);
  const [coachingError, setCoachingError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setReleaseViewsUnavailable(false);
    if (!student) {
      setSubmissions([]);
      setLoading(false);
      return;
    }
    try {
      const { error: releaseViewProbeError } = await supabase
        .from('student_answer_review_view')
        .select('submission_id, teacher_feedback')
        .limit(0);
      if (releaseViewProbeError) {
        setReleaseViewsUnavailable(true);
        setSubmissions([]);
        return;
      }
      const { data, error } = await supabase.from('student_result_view').select('*').order('submitted_at', { ascending: false });
      if (error) throw error;
      setSubmissions((data ?? []) as ResultRow[]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [student]);
  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const showReview = async (result: ResultRow) => {
    setSelected(result); setReviewLoading(true); setAnswers([]); setReviewError(false); setCoaching(null); setCoachingError('');
    try {
      const { data, error } = await supabase.from('student_answer_review_view').select('*').eq('submission_id', result.submission_id);
      if (error) throw error;
      setAnswers((data ?? []) as ReviewAnswer[]);
    } catch {
      setReviewError(true);
    } finally {
      setReviewLoading(false);
    }
  };
  const requestCoaching = async () => {
    if (!selected) return;
    setCoachingLoading(true);
    setCoachingError('');
    setCoaching(null);
    try {
      const response = await fetch('/api/student/performance-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: selected.submission_id }),
      });
      const result = await response.json() as PerformanceCoaching & { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Could not create study suggestions.');
      setCoaching(result);
    } catch (error) {
      setCoachingError(error instanceof Error ? error.message : 'Could not create study suggestions.');
    } finally {
      setCoachingLoading(false);
    }
  };
  const timeTaken = (result: ResultRow) => { const seconds = (new Date(result.submitted_at).getTime() - new Date(result.started_at).getTime()) / 1000; return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`; };
  const passed = (result: ResultRow) => {
    const percentage = result.percentage ?? (result.total_score !== null && result.total_marks ? result.total_score / result.total_marks * 100 : null);
    return percentage !== null && percentage >= 40;
  };
  const download = (result: ResultRow, details: ReviewAnswer[]) => {
    if (result.total_score === null) {
      toast.error('A score is not available for this result yet.');
      return;
    }
    const doc = new jsPDF(); const isPassed = passed(result);
    doc.setFontSize(18); doc.text('Exam Result Report', 14, 20); doc.setFontSize(11);
    doc.text(`Exam: ${result.exam_title}`, 14, 32); doc.text(`Submitted: ${new Date(result.submitted_at).toLocaleString()}`, 14, 40);
    doc.text(`Score: ${result.total_score} / ${result.total_marks}`, 14, 48); doc.text(`Result: ${isPassed ? 'Passed' : 'Failed'}`, 14, 56); doc.text(`Time taken: ${timeTaken(result)}`, 14, 64);
    autoTable(doc, { startY: 72, head: [['#', 'Question', 'Your answer', 'Correct answer', 'Result', 'Marks']], body: details.map((answer, index) => [index + 1, answer.question_text, answer.student_answer || '—', answer.correct_answer || '—', answer.is_correct === true ? 'Correct' : answer.is_correct === false ? 'Incorrect' : 'Pending', `${answer.marks_awarded ?? 0}/${answer.max_marks}`]), styles: { fontSize: 8 }, headStyles: { fillColor: [31, 74, 63] } });
    doc.save(`result_${result.exam_title.replace(/[^a-z0-9]+/gi, '_')}.pdf`); toast.success('Result downloaded.');
  };
  return (
    <div className="space-y-5">
      <PageHeader title="My results" description="Review your scores and feedback from completed tests." action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()} loading={loading}>Refresh</Button>} />
      {loading ? <div className="grid min-h-48 place-items-center"><Spinner size="lg" /></div>
        : loadError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-clay-bg px-4 py-3 text-sm text-orbit-clay-ink"><span>Results could not be loaded. Your results have not been changed.</span><Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button></div>
          : releaseViewsUnavailable ? <div role="status" className="rounded-md bg-orbit-saf-bg px-4 py-4 text-sm text-orbit-saf-ink">Scores and answer reviews are hidden until the release-gated results service is available. Your submission records are unchanged.</div>
          : submissions.length === 0 ? <div className="py-16 text-center text-sm text-orbit-muted">No released results yet. Complete a test and wait for your teacher to release the result.</div>
          : <div className="overflow-x-auto">
            <table className="ui-table min-w-0" aria-label="My results">
              <thead><tr><th scope="col">Test</th><th scope="col" className="hidden md:table-cell">Batch</th><th scope="col">Score</th><th scope="col">Status</th><th scope="col" className="hidden lg:table-cell">Submitted</th><th scope="col"><span className="sr-only">Review</span></th></tr></thead>
              <tbody>{submissions.map((result) => <tr key={result.submission_id}>
                <td className="font-medium text-orbit-ink">{result.exam_title}</td>
                <td className="hidden md:table-cell">{result.batch_name ?? '—'}</td>
                <td className="font-semibold text-orbit-ink">{result.total_score === null ? 'Awaiting grading' : `${result.total_score} / ${result.total_marks}`}</td>
                <td><Badge variant={result.total_score === null ? 'saf' : passed(result) ? 'sage' : 'clay'}>{result.total_score === null ? 'Awaiting grading' : passed(result) ? 'Passed' : 'Not passed'}</Badge></td>
                <td className="hidden lg:table-cell">{new Date(result.submitted_at).toLocaleString('en-IN')}</td>
                <td><button type="button" onClick={() => void showReview(result)} className="ui-icon-button" aria-label={`Review ${result.exam_title}`}><Eye className="h-4 w-4" /></button></td>
              </tr>)}</tbody>
            </table>
          </div>}

      {selected && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className="ui-card--dialog max-h-[90vh] w-full max-w-4xl overflow-auto p-5 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="result-review-title">
          <header className="flex items-start justify-between gap-4 border-b border-orbit-line pb-4">
            <div><h2 id="result-review-title" className="font-display text-xl font-semibold text-orbit-ink">{selected.exam_title}</h2><p className="mt-1 text-sm text-orbit-muted">{selected.total_score === null ? 'Awaiting grading' : `${selected.total_score} / ${selected.total_marks} · ${passed(selected) ? 'Passed' : 'Not passed'}`}</p></div>
            <button type="button" onClick={() => setSelected(null)} aria-label="Close result review" className="ui-icon-button"><X className="h-5 w-5" /></button>
          </header>
          <div className="flex flex-wrap justify-end gap-2 py-4">
            <Button variant="secondary" size="sm" onClick={() => void requestCoaching()} loading={coachingLoading} disabled={reviewLoading || selected.total_score === null} icon={<Sparkles className="h-4 w-4" />}>Study suggestions</Button>
            <Button variant="secondary" size="sm" onClick={() => download(selected, answers)} disabled={reviewLoading || selected.total_score === null} icon={<Download className="h-4 w-4" />}>Download result</Button>
          </div>
          {coachingError && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-clay-bg px-3 py-2 text-sm text-orbit-clay-ink"><span>{coachingError}</span><Button variant="secondary" size="sm" onClick={() => void requestCoaching()}>Retry</Button></div>}
          {coaching && <section aria-labelledby="study-coaching-title" className="mb-5 space-y-4 bg-orbit-pine-bg/60 p-4 sm:p-5">
            <div><h3 id="study-coaching-title" className="font-display text-lg font-semibold text-orbit-ink">A practical next step</h3><p className="mt-1 text-sm text-orbit-ink">{coaching.summary}</p></div>
            {coaching.strengths.length > 0 && <div><h4 className="text-xs font-semibold uppercase tracking-wide text-orbit-sage-ink">What is going well</h4><ul className="mt-2 list-inside list-disc space-y-1 text-sm text-orbit-ink">{coaching.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
            {coaching.focus_areas.length > 0 && <div><h4 className="text-xs font-semibold uppercase tracking-wide text-orbit-sage-ink">Focus areas</h4><div className="mt-2 space-y-3">{coaching.focus_areas.map((area, index) => <article key={`${area.topic}-${index}`} className="text-sm"><p className="font-semibold text-orbit-ink">{area.topic}</p><p className="mt-0.5 text-orbit-muted">{area.evidence}</p><p className="mt-1 text-orbit-ink">Try: {area.action}</p></article>)}</div></div>}
            {coaching.next_steps.length > 0 && <div><h4 className="text-xs font-semibold uppercase tracking-wide text-orbit-sage-ink">Next steps</h4><ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-orbit-ink">{coaching.next_steps.map((item, index) => <li key={index}>{item}</li>)}</ol></div>}
            <p className="text-xs text-orbit-muted">Suggestions are generated from your released results; use your teacher’s guidance too.</p>
          </section>}
          {coachingLoading && <p role="status" className="mb-4 text-sm text-orbit-muted">Preparing suggestions from your released result…</p>}
          {reviewLoading ? <div className="py-12 text-center text-orbit-muted" role="status">Loading review…</div>
            : reviewError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-8 text-sm text-orbit-clay-ink"><span>Answer review could not be loaded.</span><Button variant="secondary" size="sm" onClick={() => void showReview(selected)}>Retry</Button></div>
            : answers.length ? <div className="divide-y divide-orbit-line">{answers.map((answer, index) => <article key={answer.question_id} className="py-4 text-sm">
              <p className="font-medium text-orbit-ink">{String(index + 1).padStart(2, '0')} · {answer.question_text}</p>
              <div className="mt-3 grid gap-3 text-orbit-muted sm:grid-cols-3"><p>Your answer: <b className="text-orbit-ink">{answer.student_answer || '—'}</b></p><p>Correct: <b className="text-orbit-ink">{answer.correct_answer || '—'}</b></p><p className={answer.is_correct ? 'text-orbit-sage-ink' : answer.is_correct === false ? 'text-orbit-clay-ink' : 'text-orbit-muted'}>{answer.question_type === 'theoretical' ? 'Teacher-reviewed' : answer.is_correct ? 'Correct' : answer.is_correct === false ? 'Incorrect' : 'Pending'} · {answer.marks_awarded ?? 0}/{answer.max_marks}</p></div>
              {answer.teacher_feedback && <p className="mt-3 border-l-2 border-orbit-sage pl-3 text-orbit-muted"><b className="text-orbit-ink">Teacher feedback:</b> {answer.teacher_feedback}</p>}
            </article>)}</div> : <p className="py-10 text-center text-sm text-orbit-muted">No answer review is available for this result.</p>}
        </section>
      </div>}
    </div>
  );
}
