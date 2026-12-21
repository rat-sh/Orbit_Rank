'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, CircleAlert, Download, GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Spinner } from '@/shared/components/ui/Spinner';
import { fetchQuestionAnalytics, fetchSubmissions, fetchTeacherExams, type TeacherQuestionAnalytics } from '../services/teacher-results.service';

type TeacherExam = Awaited<ReturnType<typeof fetchTeacherExams>>[number];
type ResultSummary = Awaited<ReturnType<typeof fetchSubmissions>>[number];

const DISTRIBUTION = [
  { label: '0–20%', min: 0, max: 20 },
  { label: '21–40%', min: 20, max: 40 },
  { label: '41–60%', min: 40, max: 60 },
  { label: '61–80%', min: 60, max: 80 },
  { label: '81–100%', min: 80, max: 101 },
];

export function TeacherAnalyticsPage() {
  const { user } = useAuth();
  const [exams, setExams] = useState<TeacherExam[]>([]);
  const [examId, setExamId] = useState('');
  const [results, setResults] = useState<ResultSummary[]>([]);
  const [questions, setQuestions] = useState<TeacherQuestionAnalytics[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [examLoadError, setExamLoadError] = useState(false);
  const [analysisError, setAnalysisError] = useState(false);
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
      void fetchTeacherExams().then((data) => {
        if (cancelled) return;
        setExams(data);
        if (data.length) setExamId(data[0].id);
      }).catch(() => {
        if (!cancelled) setExamLoadError(true);
      }).finally(() => {
        if (!cancelled) setLoadingExams(false);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [reloadKey, user]);

  const load = useCallback(async () => {
    if (!user || !examId) return;
    setLoadingAnalysis(true);
    setAnalysisError(false);
    setResults([]);
    setQuestions([]);
    try {
      const [resultRows, questionRows] = await Promise.all([
        fetchSubmissions(examId), fetchQuestionAnalytics(examId),
      ]);
      setResults(resultRows);
      setQuestions(questionRows);
    } catch {
      setAnalysisError(true);
      toast.error('Could not load test analytics.');
    } finally {
      setLoadingAnalysis(false);
    }
  }, [examId, user]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const completed = results.filter((result) => result.grading_status === 'completed');
  const scoredResults = completed.flatMap((result) => {
    const percentage = result.percentage ?? (result.score !== null && result.exams.total_marks ? result.score / result.exams.total_marks * 100 : null);
    return percentage === null || result.score === null ? [] : [{ result, percentage }];
  });
  const scores = scoredResults.map((row) => row.percentage);
  const average = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
  const lowAccuracy = useMemo(() => questions.filter((question): question is typeof question & { accuracy_pct: number } => question.accuracy_pct !== null)
    .sort((left, right) => left.accuracy_pct - right.accuracy_pct).slice(0, 6), [questions]);
  const distribution = DISTRIBUTION.map((range) => ({
    ...range,
    count: scores.filter((score) => score >= range.min && score < range.max).length,
  }));
  const maxBar = Math.max(1, ...distribution.map((row) => row.count));
  const selectedExam = exams.find((exam) => exam.id === examId);

  const exportCsv = () => {
    if (!selectedExam || !scoredResults.length) return;
    const rows = [
      ['Student', 'Score', 'Total marks', 'Percent', 'Submitted'],
      ...scoredResults.map(({ result, percentage }) => [
        result.users.full_name,
        String(result.score),
        String(result.exams.total_marks),
        percentage.toFixed(1),
        result.submitted_at,
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `${selectedExam.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-results.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (loadingExams) return <div className="grid min-h-64 place-items-center"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><Link href="/teacher/results" className="ui-link text-sm"><ArrowLeft className="mr-1 inline h-4 w-4" />Results</Link><h1 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Test analytics</h1><p className="mt-1 text-sm text-orbit-muted">Understand score patterns and which questions need another look.</p></div>
        <div className="flex gap-2"><Link className="ui-btn ui-btn--secondary ui-btn--sm" href={examId ? `/teacher/results/grading?exam=${examId}` : '/teacher/results/grading'}><GraduationCap className="h-4 w-4" />Manual grading</Link><Button variant="secondary" size="sm" onClick={exportCsv} disabled={!scoredResults.length} icon={<Download className="h-4 w-4" />}>Export CSV</Button></div>
      </header>

      {examLoadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>Test data could not be loaded, so analytics are unavailable.</span><Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>Retry</Button></div>}
      {!examLoadError && !exams.length ? <EmptyState icon={BarChart3} title="No tests to analyse" description="Create a test and results will appear here after students submit." /> : exams.length > 0 ? <>
        <div className="max-w-xl"><label className="ui-field__label" htmlFor="analytics-exam">Test</label><select id="analytics-exam" value={examId} onChange={(event) => setExamId(event.target.value)} className="ui-input">{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}</select></div>
        {loadingAnalysis ? <div className="grid min-h-64 place-items-center"><Spinner size="lg" /></div> : analysisError ? <EmptyState icon={CircleAlert} title="Analytics unavailable" description="The analytics service could not be read. Confirm the required results migration is available, then retry." action={<Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>} /> : !results.length ? <EmptyState icon={BarChart3} title="No submissions yet" description="Question and score analytics appear after the first student submits this test." /> : <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Test performance summary">
            {[
              { label: 'Submitted', value: results.length },
              { label: 'Class average', value: average === null ? '—' : `${average.toFixed(1)}%` },
              { label: 'Highest score', value: scores.length ? `${Math.max(...scores).toFixed(1)}%` : '—' },
              { label: 'Still to grade', value: results.filter((result) => result.grading_status === 'pending').length },
            ].map((metric) => <Card key={metric.label}><p className="text-sm text-orbit-muted">{metric.label}</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{metric.value}</p></Card>)}
          </section>

          <div className="grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
            <Card>
              <CardHeader title="Score distribution" description={`${completed.length} fully graded submission${completed.length === 1 ? '' : 's'}`} />
              {completed.length ? <div className="mt-5 flex h-48 items-end gap-3" role="img" aria-label="Distribution of scores across percentage ranges">
                {distribution.map((range) => <div key={range.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-xs font-semibold text-orbit-ink">{range.count}</span><div className="flex h-32 w-full items-end rounded-t-md bg-orbit-bg"><div className="w-full rounded-t-md" style={{ height: `${Math.max(4, range.count / maxBar * 100)}%`, backgroundColor: range.min >= 60 ? 'var(--orbit-sage)' : range.min >= 40 ? 'var(--orbit-saf)' : 'var(--orbit-clay)' }} /></div><span className="text-center text-[11px] text-orbit-muted">{range.label}</span>
                </div>)}
              </div> : <p className="mt-4 text-sm text-orbit-muted">No fully graded submissions yet.</p>}
            </Card>

            <Card padding={false}>
              <CardHeader title="Questions to review" description="Lowest accuracy first. Written answers use awarded marks once graded." />
              {lowAccuracy.length ? <div className="divide-y divide-orbit-line">{lowAccuracy.map((question) => {
                const accuracy = question.accuracy_pct;
                return <div key={question.question_id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="text-xs font-semibold uppercase text-orbit-muted">Q{question.question_order + 1} · {question.question_type === 'theoretical' ? 'Written' : 'Objective'}</p><p className="mt-1 line-clamp-2 text-sm font-medium text-orbit-ink">{question.question_text}</p></div><Badge variant={accuracy < 45 ? 'clay' : accuracy < 65 ? 'saf' : 'sage'}>{accuracy.toFixed(0)}%</Badge></div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-orbit-bg"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, accuracy))}%`, backgroundColor: accuracy < 45 ? 'var(--orbit-clay)' : 'var(--orbit-sage)' }} /></div>
                  <p className="mt-2 text-xs text-orbit-muted">{question.response_count} response{question.response_count === 1 ? '' : 's'} · {question.max_marks} mark{question.max_marks === 1 ? '' : 's'}{question.pending_manual_count ? ` · ${question.pending_manual_count} written answer${question.pending_manual_count === 1 ? '' : 's'} awaiting grading` : ''}</p>
                </div>;
              })}</div> : <EmptyState icon={CircleAlert} title="No question data" description="This test does not have scored question responses yet." />}
            </Card>
          </div>

          <Card padding={false}>
            <CardHeader title="Submitted students" description={selectedExam?.title} />
            <div className="divide-y divide-orbit-line">{results.map((result) => <div key={result.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"><span className="min-w-40 flex-1 text-sm font-medium text-orbit-ink">{result.users.full_name}</span><span className="text-sm text-orbit-muted">{result.grading_status === 'pending' ? 'Written answers awaiting grading' : result.score === null ? 'Score unavailable' : `${result.score} / ${result.exams.total_marks}`}</span><Badge variant={result.grading_status === 'pending' ? 'clay' : result.results_released_at ? 'sage' : 'saf'}>{result.grading_status === 'pending' ? 'Needs grading' : result.results_released_at ? 'Released' : 'Private'}</Badge></div>)}</div>
          </Card>
        </>}
      </> : null}
    </div>
  );
}
