'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Archive, BookOpen, Eye, Trash2, Edit2, Copy, FileText, MoreVertical,
  Check, List, AlignLeft, RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/shared/services/supabase-client';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { QuestionExtractionUpload } from '@/features/question-extraction/components/QuestionExtractionUpload';
import type { ExtractedQuestion } from '@/features/question-extraction/types/extraction.types';
import type { Exam, Question } from '@/shared/types/database.types';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';

/* ─── Types ──────────────────────────────────────────────────────────────── */

interface ExamBankRow extends Exam {
  questionCount: number;
  questions: Question[];
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */

function statusBadge(status: string | undefined) {
  switch (status) {
    case 'scheduled': return { label: 'Scheduled', cls: 'ui-pill--pine' };
    case 'active':    return { label: 'Active',    cls: 'ui-pill--sage' };
    case 'completed': return { label: 'Completed', cls: 'ui-pill--neutral' };
    case 'archived':  return { label: 'Archived',  cls: 'ui-pill--neutral' };
    default:          return { label: 'Draft',     cls: 'ui-pill--saf' };
  }
}

function diffColor(d: string | null) {
  if (d === 'easy') return 'ui-pill--sage';
  if (d === 'hard') return 'ui-pill--clay';
  return 'ui-pill--saf';
}

function formatDate(d: string | null | undefined) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* ─── Question Card (Figma-style — matches Exam Builder) ─────────────── */

function QuestionViewCard({ q, index }: { q: Question; index: number }) {
  return (
    <article className="border-b border-orbit-line py-5 last:border-b-0">
      <div>
        <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
          {/* Left: question content */}
          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 text-xs font-semibold text-orbit-muted">
                Q{index + 1}
              </span>
              <div className="flex-1 space-y-2">
                <p className="text-sm font-medium leading-relaxed text-orbit-ink">{q.question_text}</p>
                {q.question_image && (
                  <img src={q.question_image} alt="Question illustration" className="h-24 max-w-full rounded-md bg-orbit-bg object-contain" />
                )}
              </div>
            </div>

            {/* MCQ Options */}
            {q.question_type === 'mcq' && q.options && q.options.length > 0 && (
              <div className="ml-9 space-y-2">
                {q.options.map((opt, i) => {
                  const isCorrect = opt === q.correct_answer;
                  const imgUrl = q.option_images?.[i];
                  return (
                    <div key={i} className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${isCorrect ? 'bg-orbit-sage-bg text-orbit-sage-ink' : 'text-orbit-muted'}`}>
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-semibold ${isCorrect ? 'bg-orbit-sage-ink text-orbit-on-primary' : 'bg-orbit-track text-orbit-muted'}`}>
                        {isCorrect ? <Check className="h-3 w-3" /> : String.fromCharCode(65 + i)}
                      </span>
                      {imgUrl
                        ? <img src={imgUrl} alt={`opt ${i + 1}`} className="h-14 rounded object-contain" />
                        : <span>{String.fromCharCode(65 + i)}. {opt}</span>
                      }
                      {isCorrect && <span className="ml-auto text-xs font-semibold">Correct answer</span>}
                    </div>
                  );
                })}
              </div>
            )}

            {/* True/False */}
            {q.question_type === 'true_false' && (
              <div className="ml-9 flex gap-3">
                {['True', 'False'].map((o) => {
                  const isCorrect = q.correct_answer === o;
                  return (
                    <div key={o} className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${isCorrect ? 'bg-orbit-sage-bg font-medium text-orbit-sage-ink' : 'text-orbit-muted'}`}>
                      {isCorrect && <Check className="h-4 w-4" aria-hidden="true" />}
                      {o}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Numerical */}
            {q.question_type === 'numerical' && q.correct_answer && (
              <div className="ml-9 rounded-md bg-orbit-sage-bg px-3 py-2 text-sm text-orbit-sage-ink">
                <strong>Answer:</strong> {q.correct_answer}
              </div>
            )}

            {/* Theoretical */}
            {q.question_type === 'theoretical' && (
              <div className="ml-9 border-l-2 border-orbit-sage py-2 pl-3 text-xs italic text-orbit-muted">
                Long answer · manually graded
              </div>
            )}
          </div>

          {/* Right: metadata */}
          <div className="grid w-full grid-cols-2 gap-x-3 gap-y-2 border-t border-orbit-line pt-3 sm:w-[152px] sm:shrink-0 sm:grid-cols-1 sm:border-t-0 sm:pt-0">
            <div className="flex items-center gap-2 text-orbit-muted">
              {q.question_type === 'mcq' && <List className="h-4 w-4 text-orbit-muted" />}
              {q.question_type === 'true_false' && <Check className="h-4 w-4 text-orbit-muted" />}
              {(q.question_type === 'numerical' || q.question_type === 'theoretical') && <AlignLeft className="h-4 w-4 text-orbit-muted" />}
              <span className="text-xs font-medium capitalize text-orbit-muted">
                {q.question_type === 'true_false' ? 'True / False' : q.question_type === 'mcq' ? 'Multiple Choice' : q.question_type}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-xs text-orbit-muted">Marks</span>
              <span className="text-sm font-semibold text-orbit-sage-ink">+{q.positive_marks ?? q.marks}</span>
              {(q.negative_marks ?? 0) > 0 && (
                <span className="text-sm font-semibold text-red-500">−{q.negative_marks}</span>
              )}
            </div>
            {q.difficulty && (
              <span className={`ui-pill w-fit capitalize ${diffColor(q.difficulty)}`}>
                {q.difficulty}
              </span>
            )}
            {q.is_pyq && (
              <span className="ui-pill ui-pill--saf w-fit">
                <Archive className="h-3 w-3" /> Past paper
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/* ─── Row Action Menu ────────────────────────────────────────────────────── */

function RowActionMenu({
  onView, onEdit, onDuplicate, onDelete,
}: {
  onView: () => void; onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const actions = [
    { icon: Eye, label: 'View Questions', onClick: onView },
    { icon: Edit2, label: 'Edit Exam', onClick: onEdit },
    { icon: Copy, label: 'Duplicate Exam', onClick: onDuplicate },
    { icon: Trash2, label: 'Delete', onClick: onDelete, danger: true },
  ];

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} aria-label="Open question actions" aria-expanded={open}
        className="ui-icon-button border-transparent bg-transparent text-orbit-muted">
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="ui-menu right-0 top-9 text-sm">
          {actions.map(({ icon: Icon, label, onClick, danger }) => (
            <button type="button" key={label}
              onClick={() => { setOpen(false); onClick(); }}
              className={`ui-menu__item ${danger ? 'ui-menu__item--danger' : ''}`}>
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Main Page ──────────────────────────────────────────────────────────── */

export function QuestionBankPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [examRows, setExamRows] = useState<ExamBankRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [viewingExam, setViewingExam] = useState<ExamBankRow | null>(null);
  const [filterExam, setFilterExam] = useState('all');

  /* Fetch exams + question counts */
  const fetchData = useCallback(async () => {
    if (!user) {
      setExamRows([]);
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    setExamRows([]);
    try {
      const { data: examsData, error: examsError } = await supabase
        .from('exams')
        .select('*, batches(*)')
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false });
      if (examsError) throw examsError;

      const rows: ExamBankRow[] = await Promise.all(
        (examsData ?? []).map(async (exam) => {
          const { data: questions, error: questionsError } = await supabase
            .from('questions')
            .select('*')
            .eq('exam_id', exam.id)
            .order('order_index');
          if (questionsError) throw questionsError;
          return {
            ...exam,
            questionCount: questions?.length ?? 0,
            questions: (questions ?? []) as Question[],
          };
        })
      );

      setExamRows(rows);
    } catch {
      setLoadError(true);
      setExamRows([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void fetchData(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [fetchData]);

  /* Filtered rows */
  const filtered = filterExam === 'all'
    ? examRows
    : examRows.filter((e) => e.id === filterExam);

  /* Stats */
  const totalQuestions = examRows.reduce((s, e) => s + e.questionCount, 0);
  const totalExams = examRows.length;
  const publishedExams = examRows.filter((e) => e.is_published).length;
  const draftExams = examRows.filter((e) => !e.is_published).length;

  /* Actions */
  const handleDuplicate = async (exam: ExamBankRow) => {
    if (!user) return;
    const { data: newExam, error: examErr } = await supabase.from('exams').insert({
      teacher_id: user.id,
      batch_id: exam.batch_id,
      batch_ids: exam.batch_ids,
      title: `${exam.title} (Copy)`,
      subject: exam.subject,
      duration_minutes: exam.duration_minutes,
      total_marks: 0,
      scheduled_at: exam.scheduled_at,
      allow_pyq: exam.allow_pyq,
      no_reverse_back: exam.no_reverse_back,
      per_question_time_seconds: exam.per_question_time_seconds,
      negative_marking: false,
      negative_marks_per_wrong: 0,
      is_published: false,
      status: 'draft',
    }).select().single();
    if (examErr || !newExam) { toast.error('Duplicate failed'); return; }

    if (exam.questions.length > 0) {
      await supabase.from('questions').insert(
        exam.questions.map(({ id: _id, ...q }) => ({ ...q, exam_id: newExam.id }))
      );
    }
    toast.success('Exam duplicated!');
    fetchData();
  };

  const handleDelete = async (exam: ExamBankRow) => {
    if (!confirm(`Delete "${exam.title}" and all its questions? This cannot be undone.`)) return;
    const { error: questionsError } = await supabase.from('questions').delete().eq('exam_id', exam.id);
    if (questionsError) { toast.error(questionsError.message); return; }
    const { error } = await supabase.from('exams').delete().eq('id', exam.id);
    if (error) { toast.error('Delete failed'); return; }
    toast.success('Exam deleted.');
    if (viewingExam?.id === exam.id) setViewingExam(null);
    fetchData();
  };

  const startImportedExam = (questions: ExtractedQuestion[]) => {
    sessionStorage.setItem('x-pert:pending-question-import', JSON.stringify(questions));
    router.push('/teacher/exams?import=questions');
  };

  /* ─── View Questions Panel ─────────────────────────────────────────────── */

  if (viewingExam) {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <button onClick={() => setViewingExam(null)}
              className="mb-2 flex items-center gap-1 text-sm font-medium text-orbit-pine hover:underline">
              ← Back to Question Bank
            </button>
            <h2 className="font-display text-2xl font-semibold text-orbit-ink">{viewingExam.title}</h2>
            <p className="mt-1 text-sm text-orbit-muted">
              {viewingExam.subject} · {viewingExam.questionCount} questions · {viewingExam.total_marks} marks
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs px-3 py-1 rounded-full font-medium ${statusBadge(viewingExam.status).cls}`}>
              {statusBadge(viewingExam.status).label}
            </span>
          </div>
        </div>

        {/* Question Cards — Figma-style, matching Exam Builder */}
        {viewingExam.questions.length === 0 ? (
          <div className="py-16 text-center">
            <Archive className="mx-auto mb-3 h-7 w-7 text-orbit-muted" strokeWidth={1.6} />
            <p className="text-orbit-muted">No questions in this exam.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {viewingExam.questions.map((q, i) => (
              <QuestionViewCard key={q.id} q={q} index={i} />
            ))}
            <div className="pt-2 text-center text-xs text-orbit-muted">
              {viewingExam.questions.length} question{viewingExam.questions.length !== 1 ? 's' : ''} · {viewingExam.questions.reduce((s, q) => s + (q.positive_marks ?? q.marks), 0)} marks total
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ─── Main View: Exam summary cards ────────────────────────────────────── */

  return (
    <div className="portal-page question-bank space-y-8">
      {/* Header */}
      <div className="flex justify-between items-center gap-4 flex-wrap">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-orbit-ink">Question bank</h2>
          <p className="mt-2 text-sm text-orbit-muted">Browse and manage your saved questions</p>
        </div>
        <div className="w-full lg:w-auto lg:max-w-xl">
          <QuestionExtractionUpload onExtracted={startImportedExam} />
        </div>
      </div>

      {/* Stats */}
      <div className="question-bank__stats grid grid-cols-2 gap-x-6 gap-y-5 border-y border-orbit-line py-5 md:grid-cols-4">
        {[
          { label: 'Total Exams', val: totalExams, Icon: FileText },
          { label: 'Total Questions', val: totalQuestions, Icon: BookOpen },
          { label: 'Published', val: publishedExams, Icon: Check },
          { label: 'Drafts', val: draftExams, Icon: Edit2 },
        ].map(({ label, val, Icon }) => (
          <div key={label} className="flex items-center gap-3">
            <div className="text-orbit-pine"><Icon className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" /></div>
            <div>
              <p className="text-xs text-orbit-muted">{label}</p>
              <p className="font-display text-2xl font-semibold leading-tight text-orbit-ink">{val}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filter */}
      {examRows.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm font-medium text-orbit-ink" htmlFor="question-bank-filter">Filter questions</label>
          <select value={filterExam} onChange={(e) => setFilterExam(e.target.value)}
            id="question-bank-filter" className="ui-select w-full max-w-sm">
            <option value="all">All Exams</option>
            {examRows.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
          <span className="text-sm text-orbit-muted">{filtered.length} exam{filtered.length !== 1 ? 's' : ''}</span>
        </div>
      )}

      {/* Exam list */}
      {loading ? (
        <div className="grid place-items-center py-16" role="status" aria-label="Loading question bank">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orbit-pine border-t-transparent" />
        </div>
      ) : loadError ? (
        <EmptyState
          icon={Archive}
          title="Question bank unavailable"
          description="Tests or their questions could not be loaded. The bank is not being shown as empty."
          action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void fetchData()}>Retry</Button>}
        />
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center">
          <Archive className="mx-auto mb-3 h-7 w-7 text-orbit-pine" strokeWidth={1.6} aria-hidden="true" />
          <p className="text-orbit-muted">No exams found. Create exams and add questions first.</p>
        </div>
      ) : (
        <div className="question-bank__table border-y border-orbit-line">
          {/* Table Header */}
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(100px,140px)_90px_110px_100px_44px] gap-4 border-b border-orbit-line py-3 text-xs font-medium text-orbit-muted lg:grid">
            <span>Test</span>
            <span>Subject</span>
            <span className="text-center">Questions</span>
            <span>Created</span>
            <span className="text-center">Status</span>
            <span><span className="sr-only">Actions</span></span>
          </div>

          {/* Table Rows */}
          <div className="divide-y divide-orbit-line">
            {filtered.map((exam) => {
              const badge = statusBadge(exam.status);
              return (
                <div key={exam.id}
                  className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(100px,140px)_90px_110px_100px_44px] lg:gap-4">
                  {/* Title */}
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <button type="button" onClick={() => setViewingExam(exam)}
                      className="block max-w-full text-left text-sm font-semibold text-orbit-ink transition-colors hover:text-orbit-pine focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orbit-pine">
                      {exam.title}
                    </button>
                    <span className="mt-0.5 block text-sm text-orbit-muted lg:hidden">{exam.subject || 'Subject not set'}</span>
                  </div>

                  {/* Subject */}
                  <span className="hidden truncate text-sm text-orbit-muted lg:block">{exam.subject || '—'}</span>

                  {/* Questions count */}
                  <div className="flex items-center gap-1.5 text-sm text-orbit-muted lg:justify-center">
                    <BookOpen className="h-4 w-4 text-orbit-pine lg:hidden" aria-hidden="true" />
                    {exam.questionCount} questions
                  </div>

                  {/* Created */}
                  <span className="text-xs text-orbit-muted">{formatDate(exam.created_at)}</span>

                  {/* Status */}
                  <div className="text-left lg:text-center">
                    <span className={`ui-pill ${badge.cls}`}>{badge.label}</span>
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end lg:justify-center">
                    <RowActionMenu
                      onView={() => setViewingExam(exam)}
                      onEdit={() => router.push('/teacher/exams')}
                      onDuplicate={() => handleDuplicate(exam)}
                      onDelete={() => handleDelete(exam)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
