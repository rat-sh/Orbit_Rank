'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpenCheck, Download, Eye, GraduationCap, RefreshCw, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Spinner } from '@/shared/components/ui/Spinner';
import {
  fetchResultAnswers, fetchTeacherResults, fetchTeacherExams, releaseExamResults,
  type TeacherResult, type TeacherResultAnswer,
} from '../services/teacher-results.service';
import { downloadResultPDF } from '../utils/results-pdf.utils';

type TeacherExam = Awaited<ReturnType<typeof fetchTeacherExams>>[number];

const formatDuration = (startedAt: string, submittedAt: string) => {
  const seconds = Math.max(0, Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000));
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

export function TeacherResultsPage() {
  const { user } = useAuth();
  const [exams, setExams] = useState<TeacherExam[]>([]);
  const [results, setResults] = useState<TeacherResult[]>([]);
  const [selectedExam, setSelectedExam] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [selected, setSelected] = useState<TeacherResult | null>(null);
  const [answers, setAnswers] = useState<TeacherResultAnswer[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!user) return;
    if (quiet) setRefreshing(true); else setLoading(true);
    setLoadError(false);
    try {
      const [examList, submissions] = await Promise.all([
        fetchTeacherExams(), fetchTeacherResults(selectedExam === 'all' ? null : selectedExam),
      ]);
      setExams(examList);
      setResults(submissions);
    } catch {
      setLoadError(true);
      toast.error('Could not load results. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedExam, user]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return results;
    return results.filter((result) =>
      result.student_name.toLocaleLowerCase().includes(query)
      || result.exam_title.toLocaleLowerCase().includes(query)
      || result.batch_name.toLocaleLowerCase().includes(query),
    );
  }, [results, search]);

  const completed = filtered.filter((result) => result.grading_status === 'completed');
  const percentages = completed.flatMap((result) => {
    const percentage = result.percentage ?? (result.total_score !== null && result.total_marks ? result.total_score / result.total_marks * 100 : null);
    return percentage === null ? [] : [percentage];
  });
  const average = percentages.length ? percentages.reduce((sum, percentage) => sum + percentage, 0) / percentages.length : null;
  const passRate = percentages.length ? percentages.filter((percentage) => percentage >= 40).length / percentages.length * 100 : null;
  const activeExam = exams.find((exam) => exam.id === selectedExam);
  const examResults = selectedExam === 'all' ? [] : results;
  const canRelease = Boolean(activeExam?.manual_grading_required)
    && examResults.length > 0
    && examResults.every((result) => result.grading_status === 'completed')
    && examResults.some((result) => !result.results_released_at);

  const openResult = async (result: TeacherResult) => {
    setSelected(result);
    setAnswers([]);
    setDetailLoading(true);
    try {
      setAnswers(await fetchResultAnswers(result.submission_id));
    } catch {
      toast.error('Could not load this student’s answer review.');
    } finally {
      setDetailLoading(false);
    }
  };

  const exportResult = async (result: TeacherResult, details?: TeacherResultAnswer[]) => {
    if (result.total_score === null) {
      toast.error('This result does not have a released score to export yet.');
      return;
    }
    try {
      const answerDetails = details ?? await fetchResultAnswers(result.submission_id);
      await downloadResultPDF({
        studentName: result.student_name,
        examTitle: result.exam_title,
        score: result.total_score,
        totalMarks: result.total_marks,
        submittedAt: result.submitted_at,
        answers: answerDetails.map((answer) => ({
          question_text: answer.question_text,
          student_answer: answer.student_answer ?? undefined,
          correct_answer: answer.correct_answer ?? undefined,
          is_correct: answer.is_correct ?? undefined,
          marks_awarded: answer.marks_awarded,
        })),
      });
    } catch {
      toast.error('Could not create the result report.');
    }
  };

  const publishResults = async () => {
    if (!activeExam || !canRelease) return;
    setReleasing(true);
    try {
      const count = await releaseExamResults(activeExam.id);
      toast.success(`Results released to ${count} submitted ${count === 1 ? 'student' : 'students'}.`);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Results could not be released.');
    } finally {
      setReleasing(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Results</h1>
          <p className="mt-1 text-sm text-orbit-muted">Review submitted work, analyse question performance and release finished results.</p>
        </div>
        <Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load(true)} loading={refreshing}>Refresh</Button>
      </header>

      {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>{results.length ? 'Latest results could not be refreshed; showing the last successfully loaded records.' : 'Results could not be loaded. This may indicate an unavailable results service.'}</span><Button variant="secondary" size="sm" onClick={() => void load(true)}>Retry</Button></div>}

      <div className="flex flex-wrap gap-2">
        <Link href={selectedExam === 'all' ? '/teacher/results/analytics' : `/teacher/results/analytics?exam=${selectedExam}`} className="ui-btn ui-btn--secondary ui-btn--sm"><BarChart3 className="h-4 w-4" />Test analytics</Link>
        <Link href={selectedExam === 'all' ? '/teacher/results/grading' : `/teacher/results/grading?exam=${selectedExam}`} className="ui-btn ui-btn--secondary ui-btn--sm"><GraduationCap className="h-4 w-4" />Manual grading</Link>
        {canRelease && <Button size="sm" onClick={() => void publishResults()} loading={releasing} icon={<Send className="h-4 w-4" />}>Release results</Button>}
      </div>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Result summary">
        <Card><p className="text-sm text-orbit-muted">Submitted</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{loading ? '—' : filtered.length}</p></Card>
        <Card><p className="text-sm text-orbit-muted">Class average</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{loading || average === null ? '—' : `${average.toFixed(1)}%`}</p><p className="mt-1 text-xs text-orbit-muted">Graded submissions only</p></Card>
        <Card><p className="text-sm text-orbit-muted">At or above 40%</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{loading || passRate === null ? '—' : `${passRate.toFixed(1)}%`}</p></Card>
      </section>

      <Card padding={false}>
        <CardHeader title="Student results" description="Scores are kept private from students until a teacher releases them." />
        <div className="grid gap-3 px-5 pb-4 md:grid-cols-[minmax(0,1fr)_minmax(240px,0.6fr)]">
          <label className="sr-only" htmlFor="results-search">Search student, test, or batch</label>
          <input id="results-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search student, test, or batch" className="ui-input" />
          <label className="sr-only" htmlFor="results-exam-filter">Filter by test</label>
          <select id="results-exam-filter" value={selectedExam} onChange={(event) => setSelectedExam(event.target.value)} className="ui-input">
            <option value="all">All tests</option>
            {exams.map((exam) => <option value={exam.id} key={exam.id}>{exam.title}</option>)}
          </select>
        </div>
        {loading ? <div className="grid min-h-56 place-items-center"><Spinner size="lg" /></div> : loadError && results.length === 0 ? (
          <div className="px-5 pb-5"><EmptyState icon={BookOpenCheck} title="Results unavailable" description="The results service could not be read. Retry after confirming the required database migration is available." action={<Button variant="secondary" size="sm" onClick={() => void load(true)}>Retry</Button>} /></div>
        ) : filtered.length === 0 ? (
          <div className="px-5 pb-5"><EmptyState icon={BookOpenCheck} title="No submitted results yet" description="Results will appear after students submit a test assigned to one of your batches." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="ui-table min-w-0" aria-label="Student results">
              <thead><tr><th scope="col">Student</th><th scope="col">Test · batch</th><th scope="col">Score</th><th scope="col">Review state</th><th scope="col">Time taken</th><th scope="col">Submitted</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{filtered.map((result) => {
                const released = Boolean(result.results_released_at);
                const gradePending = result.grading_status !== 'completed';
                return <tr key={result.submission_id}>
                  <td className="font-medium text-orbit-ink">{result.student_name}</td>
                  <td><span className="block font-medium text-orbit-ink">{result.exam_title}</span><span className="text-xs text-orbit-muted">{result.batch_name}</span></td>
                  <td className="font-semibold text-orbit-ink">{gradePending ? <span className="text-orbit-muted">Awaiting grading</span> : result.total_score === null ? <span className="text-orbit-muted">Score unavailable</span> : `${result.total_score} / ${result.total_marks}`}</td>
                  <td><Badge variant={gradePending ? 'clay' : released ? 'sage' : 'saf'}>{gradePending ? 'Needs grading' : released ? 'Released' : 'Ready to release'}</Badge></td>
                  <td>{formatDuration(result.started_at, result.submitted_at)}</td>
                  <td>{new Date(result.submitted_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td><div className="flex items-center gap-1"><Button variant="ghost" size="sm" aria-label={`View ${result.student_name}'s result`} onClick={() => void openResult(result)} icon={<Eye className="h-4 w-4" />} /><Button variant="ghost" size="sm" aria-label={`Download ${result.student_name}'s result`} onClick={() => void exportResult(result)} disabled={result.total_score === null} icon={<Download className="h-4 w-4" />} /></div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}
      </Card>

      {selected && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className="ui-card--dialog max-h-[90vh] w-full max-w-3xl overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="result-dialog-title">
          <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-orbit-line bg-orbit-surface px-5 py-4">
            <div><h2 id="result-dialog-title" className="font-display text-xl font-semibold text-orbit-ink">{selected.student_name}</h2><p className="mt-1 text-sm text-orbit-muted">{selected.exam_title} · {selected.batch_name}</p></div>
            <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => void exportResult(selected, answers)} icon={<Download className="h-4 w-4" />}>PDF</Button><Button variant="ghost" size="sm" onClick={() => setSelected(null)} aria-label="Close result" icon={<X className="h-4 w-4" />} /></div>
          </div>
          <div className="space-y-5 p-5">
            <div className="grid gap-x-5 gap-y-3 border-y border-orbit-line py-4 sm:grid-cols-3 sm:divide-x sm:divide-orbit-line">
              <div className="sm:pr-4"><p className="text-xs text-orbit-muted">Score</p><p className="mt-1 font-semibold text-orbit-ink">{selected.total_score === null ? 'Awaiting grading' : `${selected.total_score} / ${selected.total_marks}`}</p></div>
              <div className="sm:px-4"><p className="text-xs text-orbit-muted">Time taken</p><p className="mt-1 font-semibold text-orbit-ink">{formatDuration(selected.started_at, selected.submitted_at)}</p></div>
              <div className="sm:pl-4"><p className="text-xs text-orbit-muted">Result visibility</p><p className="mt-1 font-semibold text-orbit-ink">{selected.results_released_at ? 'Released' : 'Private to teacher'}</p></div>
            </div>
            <div>
              <h3 className="mb-3 font-semibold text-orbit-ink">Answer review</h3>
              {detailLoading ? <div className="grid min-h-28 place-items-center"><Spinner /></div> : answers.length ? <ol className="divide-y divide-orbit-line">{answers.map((answer, index) => <li key={answer.question_id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold text-orbit-muted">Question {index + 1}{answer.question_type === 'theoretical' ? ' · written' : ''}</p><p className="mt-1 text-sm font-medium text-orbit-ink">{answer.question_text}</p></div><Badge variant={answer.question_type === 'theoretical' ? 'saf' : answer.is_correct ? 'sage' : 'clay'}>{answer.marks_awarded} / {answer.max_marks}</Badge></div>
                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><p><span className="text-orbit-muted">Student answer: </span>{answer.student_answer || 'No answer'}</p><p><span className="text-orbit-muted">Answer key: </span>{answer.correct_answer || 'Not set'}</p></div>
                {answer.manual_feedback && <p className="mt-3 border-l-2 border-orbit-sage pl-3 text-sm text-orbit-muted">Feedback: {answer.manual_feedback}</p>}
              </li>)}</ol> : <p className="text-sm text-orbit-muted">No question review is available for this attempt.</p>}
            </div>
            {selected.grading_status === 'pending' && <Link className="ui-btn ui-btn--primary" href={`/teacher/results/grading?exam=${selected.exam_id}`}><GraduationCap className="h-4 w-4" />Continue grading</Link>}
          </div>
        </section>
      </div>}
    </div>
  );
}
