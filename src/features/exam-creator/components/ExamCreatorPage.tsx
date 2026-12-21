'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, X, BookOpen, Search, FileUp, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/shared/services/supabase-client';
import { Batch } from '@/shared/types/database.types';
import { useAuth } from '@/contexts/AuthContext';
import { PaperItem, getQuestionsFromItems } from '@/features/question-builder/components/QuestionPaperBuilder';
import { ExtractedQuestion } from '@/features/question-extraction/components/QuestionExtractionUpload';

import { ExamDetails, ExamRow, Step, ActiveModal } from '../types/exam-creator.types';
import { createInitialPaper, paperItemsFromExtracted } from '../utils/exam-creator.utils';
import {
  fetchTeacherExams,
  saveAllQuestions,
  publishExamKey,
  duplicateExamService,
  toggleArchiveExamService,
  softDeleteExamService,
  updateExamSettingsService,
  uploadExamImage,
} from '../services/exam-creator.service';

import { StepIndicator } from './StepIndicator';
import { ExamDetailsStep } from './ExamDetailsStep';
import { ExamQuestionsStep } from './ExamQuestionsStep';
import { ExamActionMenu } from './ExamActionMenu';
import { UpdateSettingsModal } from './UpdateSettingsModal';
import { ExamPreviewModal } from './ExamPreviewModal';
import { ExamDeleteConfirmModal } from './ExamDeleteConfirmModal';
import { RegenKeyModal } from './RegenKeyModal';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Spinner } from '@/shared/components/ui/Spinner';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { statusBadge } from '../utils/exam-creator.utils';

const BLANK_DETAILS: ExamDetails = {
  title: '', subject: '', batch_ids: [], duration_minutes: 60,
  scheduled_date: '', scheduled_time: '', is_instant: false, allow_pyq: false,
  manual_grading_required: false,
  no_reverse_back: false, per_question_time_enabled: false, per_question_time_seconds: 60,
};

type PublishedSummary = {
  id: string;
  key: string;
  pin: string;
  title: string;
  batchNames: string[];
  window: string;
  duration: number;
  questionCount: number;
  totalMarks: number;
  isInstant: boolean;
};

type ExamFilter = 'all' | 'active' | 'scheduled' | 'draft' | 'completed';

export function ExamCreatorPage() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [exams, setExams] = useState<ExamRow[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [creating, setCreating] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('details');
  const [details, setDetails] = useState<ExamDetails>(BLANK_DETAILS);
  const [savedExamId, setSavedExamId] = useState<string | null>(null);
  const [paperItems, setPaperItems] = useState<PaperItem[]>(createInitialPaper);
  const [savingQuestions, setSavingQuestions] = useState(false);
  const [questionsDirty, setQuestionsDirty] = useState(false);
  const [loadingExams, setLoadingExams] = useState(true);
  const [examLoadError, setExamLoadError] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchLoadError, setBatchLoadError] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [activeExam, setActiveExam] = useState<ExamRow | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [publishedSummary, setPublishedSummary] = useState<PublishedSummary | null>(null);
  const [examFilter, setExamFilter] = useState<ExamFilter>('all');
  const [examSearch, setExamSearch] = useState('');

  const fetchExams = useCallback(async () => {
    if (!user) {
      setLoadingExams(false);
      setExamLoadError(false);
      setExams([]);
      return;
    }
    setLoadingExams(true);
    setExamLoadError(false);
    setExams([]);
    try {
      const data = await fetchTeacherExams(user.id);
      setExams(data);
    } catch (err) {
      setExamLoadError(true);
      setExams([]);
      toast.error('Failed to load exams: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setLoadingExams(false);
    }
  }, [user]);

  const fetchBatches = useCallback(async () => {
    if (!user) {
      setLoadingBatches(false);
      setBatchLoadError(false);
      setBatches([]);
      return;
    }
    setLoadingBatches(true);
    setBatchLoadError(false);
    try {
      const { data, error } = await supabase.from('batches').select('*').eq('teacher_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      setBatches(data ?? []);
    } catch {
      setBatchLoadError(true);
      setBatches([]);
    } finally {
      setLoadingBatches(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void Promise.all([fetchExams(), fetchBatches()]);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchExams, fetchBatches]);

  const handleSaveDetails = async () => {
    if (!user) return;
    if (!details.title.trim() || !details.subject.trim() || details.batch_ids.length === 0) {
      toast.error('Please fill title, subject, and select at least one batch.');
      return;
    }

    try {
      setSavedExamId(editingExamId);
      setStep('questions');
      toast.success('Exam details ready. Add questions, then save the complete paper.');
    } catch (err) {
      toast.error('Failed to save exam details: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const loadQuestionsForExam = async (examId: string) => {
    const { data, error } = await supabase.from('questions').select('*').eq('exam_id', examId).order('order_index');
    if (error) throw error;
    if (!data?.length) {
      setPaperItems(createInitialPaper());
    } else {
      const { questionsToPaperItems } = await import('@/features/question-builder/components/QuestionPaperBuilder');
      setPaperItems(questionsToPaperItems(data));
    }
    setQuestionsDirty(false);
  };

  const handlePaperChange = (items: PaperItem[]) => {
    setPaperItems(items);
    setQuestionsDirty(true);
  };

  const persistExamPaper = async (): Promise<string | null> => {
    if (!user) return null;
    setSavingQuestions(true);
    try {
      const existingExam = editingExamId ? exams.find((exam) => exam.id === editingExamId) : undefined;
      const examId = await saveAllQuestions(user.id, details, savedExamId, existingExam, paperItems);
      setSavedExamId(examId);
      setPaperItems([...paperItems]);
      setQuestionsDirty(false);
      return examId;
    } catch (err) {
      toast.error('Failed to save questions: ' + (err instanceof Error ? err.message : 'Unknown error'));
      return null;
    } finally {
      setSavingQuestions(false);
    }
  };

  const handleSaveQuestions = async (): Promise<boolean> => {
    const examId = await persistExamPaper();
    if (!examId) return false;
    toast.success('Questions saved!');
    return true;
  };

  const handleSaveAndGenerateKey = async () => {
    const examId = await persistExamPaper();
    if (!examId) return;

    try {
      const existingExam = exams.find((e) => e.id === examId);
      const result = await publishExamKey(examId, existingExam, details, paperItems);
      const questions = getQuestionsFromItems(paperItems);
      const dateLabel = details.scheduled_date
        ? new Date(details.scheduled_date + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
        : 'Schedule not set';
      setPublishedSummary({
        id: examId,
        key: result.key,
        pin: result.pin,
        title: details.title,
        batchNames: batches.filter((batch) => details.batch_ids.includes(batch.id)).map((batch) => batch.name),
        window: details.is_instant ? 'Available now · 60 min join window' : dateLabel + (details.scheduled_time ? ' · ' + details.scheduled_time : ''),
        duration: details.duration_minutes,
        questionCount: questions.length,
        totalMarks: questions.reduce((sum, question) => sum + question.positive_marks, 0),
        isInstant: details.is_instant,
      });
      toast.success(
        details.is_instant
          ? `Instant Exam live! Key: ${result.key} · PIN: ${result.pin} · 60 min join window`
          : `Exam Key: ${result.key} · PIN: ${result.pin}`
      );
      setCreating(false);
      setEditingExamId(null);
      setSavedExamId(null);
      setStep('details');
      setPaperItems(createInitialPaper());
      setDetails(BLANK_DETAILS);
      fetchExams();
    } catch (err) {
      toast.error('Failed to publish exam: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleEditExam = async (exam: ExamRow) => {
    const scheduled = exam.scheduled_at ? new Date(exam.scheduled_at) : null;
    setDetails({
      title: exam.title,
      subject: exam.subject ?? '',
      batch_ids: exam.batch_ids ?? (exam.batch_id ? [exam.batch_id] : []),
      duration_minutes: exam.duration_minutes,
      scheduled_date: scheduled ? scheduled.toISOString().slice(0, 10) : '',
      scheduled_time: scheduled ? scheduled.toTimeString().slice(0, 5) : '',
      is_instant: exam.is_instant ?? false,
      manual_grading_required: exam.manual_grading_required ?? false,
      allow_pyq: exam.allow_pyq ?? false,
      no_reverse_back: exam.no_reverse_back ?? false,
      per_question_time_enabled: !!(exam.per_question_time_seconds),
      per_question_time_seconds: exam.per_question_time_seconds ?? 60,
    });
    try {
      await loadQuestionsForExam(exam.id);
      setSavedExamId(exam.id);
      setEditingExamId(exam.id);
      setStep('questions');
      setCreating(true);
    } catch (err) {
      toast.error('Could not load this test’s questions: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleDuplicate = async (exam: ExamRow) => {
    if (!user) return;
    try {
      await duplicateExamService(user.id, exam);
      toast.success('Exam duplicated!');
      fetchExams();
    } catch (err) {
      toast.error('Duplicate failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleArchive = async (exam: ExamRow) => {
    try {
      const status = await toggleArchiveExamService(exam);
      toast.success(status === 'archived' ? 'Exam archived.' : 'Exam restored.');
      fetchExams();
    } catch (err) {
      toast.error('Failed to update status: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleDelete = async (exam: ExamRow) => {
    try {
      await softDeleteExamService(exam.id);
      toast.success('Exam deleted and archived.');
      setActiveModal(null);
      setActiveExam(null);
      fetchExams();
    } catch (err) {
      toast.error('Delete failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleUpdateSettings = async (updates: Partial<ExamDetails>) => {
    if (!activeExam) return;
    try {
      await updateExamSettingsService(activeExam, updates);
      toast.success('Settings updated!');
      setActiveModal(null);
      setActiveExam(null);
      fetchExams();
    } catch (err) {
      toast.error('Update failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const startCreating = () => {
    setPublishedSummary(null);
    setDetails(BLANK_DETAILS);
    setPaperItems(createInitialPaper());
    setSavedExamId(null);
    setEditingExamId(null);
    setStep('details');
    setQuestionsDirty(false);
    setCreating(true);
  };

  const returnToTests = () => {
    setPublishedSummary(null);
    void fetchExams();
  };

  useEffect(() => {
    if (searchParams.get('import') !== 'questions' || typeof window === 'undefined') return;
    const saved = sessionStorage.getItem('x-pert:pending-question-import');
    if (!saved) return;
    try {
      const imported = JSON.parse(saved) as ExtractedQuestion[];
      if (!Array.isArray(imported) || imported.length === 0) return;
      sessionStorage.removeItem('x-pert:pending-question-import');
      queueMicrotask(() => {
        setDetails(BLANK_DETAILS);
        setPaperItems(paperItemsFromExtracted(imported));
        setSavedExamId(null); setEditingExamId(null); setStep('details'); setQuestionsDirty(true); setCreating(true);
        toast.success('Imported questions are ready. Add exam details, then review them before saving.');
      });
    } catch {
      sessionStorage.removeItem('x-pert:pending-question-import');
      toast.error('The imported question draft could not be opened. Please upload the file again.');
    }
  }, [searchParams]);

  const filterCounts: Record<ExamFilter, number> = {
    all: exams.length,
    active: exams.filter((exam) => exam.status === 'active').length,
    scheduled: exams.filter((exam) => exam.status === 'scheduled').length,
    draft: exams.filter((exam) => !exam.status || exam.status === 'draft').length,
    completed: exams.filter((exam) => exam.status === 'completed').length,
  };
  const visibleExams = exams.filter((exam) => {
    const matchesStatus = examFilter === 'all'
      || (examFilter === 'draft' ? !exam.status || exam.status === 'draft' : exam.status === examFilter);
    const query = examSearch.trim().toLowerCase();
    const matchesSearch = !query || [exam.title, exam.subject, exam.batches?.name]
      .some((value) => value?.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });

  const batchLabelFor = (exam: ExamRow) => exam.batch_ids?.length
    ? batches.filter((batch) => exam.batch_ids?.includes(batch.id)).map((batch) => batch.name).join(', ') || `${exam.batch_ids.length} batches`
    : exam.batches?.name ?? 'Batch unavailable';

  const renderExamActions = (exam: ExamRow) => (
    <ExamActionMenu
      exam={exam}
      hasAttempts={exam.hasAttempts ?? false}
      onEdit={() => void handleEditExam(exam)}
      onSettings={() => { setActiveExam(exam); setActiveModal('settings'); }}
      onPreview={() => { setActiveExam(exam); setActiveModal('preview'); }}
      onDuplicate={() => void handleDuplicate(exam)}
      onRegenKey={() => { setActiveExam(exam); setActiveModal('regen-key'); }}
      onViewResults={() => router.push(`/teacher/results?exam=${exam.id}`)}
      onArchive={() => void handleArchive(exam)}
      onDelete={() => { setActiveExam(exam); setActiveModal('confirm-delete'); }}
    />
  );

  const cancel = () => {
    if (savedExamId && !editingExamId) {
      supabase.from('exams').delete().eq('id', savedExamId).then(() => {});
    }
    setCreating(false);
    setEditingExamId(null);
    setSavedExamId(null);
    setStep('details');
    setPaperItems(createInitialPaper());
    setDetails(BLANK_DETAILS);
    setQuestionsDirty(false);
  };

  const handleUploadImage = async (file: File): Promise<string | null> => {
    setUploadingImg(true);
    try {
      return await uploadExamImage(file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Image upload failed');
      return null;
    } finally {
      setUploadingImg(false);
    }
  };

  const handleExtractedQuestions = (extracted: ExtractedQuestion[]) => {
    setPaperItems((current) => {
      const imported = paperItemsFromExtracted(extracted);
      const isBlankInitial = current.every((item) => item.itemType === 'section' || !item.question_text);
      return isBlankInitial ? imported : [...current, ...imported];
    });
    setQuestionsDirty(true);
  };

  if (publishedSummary) {
    const studentEntryPath = `/student/exams/${publishedSummary.id}/take`;
    const studentEntryUrl = typeof window === 'undefined'
      ? studentEntryPath
      : new URL(studentEntryPath, window.location.origin).toString();
    const copyValue = async (label: string, value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        toast.success(label + ' copied');
      } catch {
        toast.error('Could not copy ' + label.toLowerCase());
      }
    };

    return (
      <div className="portal-page space-y-7">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Test published</h1>
            <p className="mt-2 text-sm text-orbit-muted">{publishedSummary.title} is ready for students.</p>
          </div>
          <Badge variant={publishedSummary.isInstant ? 'sage' : 'pine'}>{publishedSummary.isInstant ? 'Live now' : 'Published'}</Badge>
        </header>

        <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
          <Card padding={false}>
            <CardHeader title="Student access" description="Share the key and PIN with your students" />
            <div className="divide-y divide-orbit-line border-t border-orbit-line px-5 pb-2 sm:grid sm:grid-cols-2 sm:divide-y-0 sm:divide-x">
              {[
                { label: 'Test access key', value: publishedSummary.key },
                { label: 'PIN', value: publishedSummary.pin },
              ].map(({ label, value }) => <div key={label} className="flex items-center justify-between gap-4 py-4 sm:px-4 sm:first:pl-0 sm:last:pr-0">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-orbit-muted">{label}</p>
                  <span className="font-mono text-xl font-semibold tracking-wider text-orbit-ink">{value}</span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void copyValue(label, value)}>Copy</Button>
              </div>)}
            </div>
            <div className="border-t border-orbit-line px-5 py-4">
              <p className="text-xs font-semibold tracking-wide text-orbit-muted">Student entry link</p>
              <p className="mt-1 text-xs text-orbit-muted">Students must sign in and belong to a selected batch before the test opens.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-md bg-orbit-bg px-3 py-2 text-xs text-orbit-ink">{studentEntryUrl}</code>
                <Button variant="secondary" size="sm" onClick={() => void copyValue('Student link', studentEntryUrl)}>Copy link</Button>
              </div>
            </div>
          </Card>

          <Card padding={false}>
            <CardHeader title="Test details" description="Published to your selected batch" />
            <dl className="divide-y divide-orbit-line px-5 pb-2">
              {[
                { label: 'Batch', value: publishedSummary.batchNames.join(', ') || 'No batch name available' },
                { label: 'Window', value: publishedSummary.window },
                { label: 'Duration', value: publishedSummary.duration + ' min' },
                { label: 'Questions', value: String(publishedSummary.questionCount) },
                { label: 'Total marks', value: String(publishedSummary.totalMarks) },
              ].map(({ label, value }) => <div className="flex items-start justify-between gap-4 py-3 text-sm" key={label}><dt className="text-orbit-muted">{label}</dt><dd className="text-right font-medium text-orbit-ink">{value}</dd></div>)}
            </dl>
          </Card>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={returnToTests}>Back to tests</Button>
        </div>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="portal-page space-y-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">
              {editingExamId ? 'Edit Exam' : 'Create New Exam'}
            </h1>
            <p className="mt-1 text-sm text-orbit-muted">Build and schedule your question paper</p>
          </div>
          <button type="button" onClick={cancel} aria-label="Close test editor" className="ui-icon-button border-transparent bg-transparent">
            <X className="h-5 w-5 text-orbit-muted" />
          </button>
        </div>

        <StepIndicator step={step} />

        {step === 'details' ? (
          <div className="space-y-6">
            {batchLoadError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink">
                <span>Batch data could not be loaded. Select a batch after the connection recovers.</span>
                <Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void fetchBatches()}>Retry batches</Button>
              </div>
            ) : !loadingBatches && batches.length === 0 ? (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-bg px-4 py-3 text-sm text-orbit-muted">
                <span>Create a batch before assigning this test.</span>
                <Button variant="secondary" size="sm" onClick={() => router.push('/teacher/batches')}>Open batches</Button>
              </div>
            ) : null}
            <ExamDetailsStep details={details} setDetails={setDetails} batches={batches} />
            <div className="flex items-center justify-between">
              <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
              <Button type="button" onClick={handleSaveDetails} disabled={loadingBatches || batchLoadError || batches.length === 0} icon={<Plus className="h-4 w-4" />}>
                Next: Add Questions
              </Button>
            </div>
          </div>
        ) : (
          <ExamQuestionsStep
            title={details.title}
            subject={details.subject}
            paperItems={paperItems}
            questionsDirty={questionsDirty}
            savingQuestions={savingQuestions}
            uploadingImg={uploadingImg}
            editingExamId={editingExamId}
            isInstant={details.is_instant}
            onPaperChange={handlePaperChange}
            onUploadImage={handleUploadImage}
            onExtractedQuestions={handleExtractedQuestions}
            onBack={async () => {
              if (questionsDirty) {
                const ok = await handleSaveQuestions();
                if (!ok) return;
              }
              setStep('details');
            }}
            onSaveQuestions={handleSaveQuestions}
            onSaveAndGenerateKey={handleSaveAndGenerateKey}
          />
        )}
      </div>
    );
  }

  return (
    <div className="portal-page space-y-7">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Tests</h1>
          <p className="mt-2 text-sm text-orbit-muted">Manage question papers, access, and results</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => router.push('/teacher/exams/import')} icon={<FileUp className="h-4 w-4" />}>
            Review paper import
          </Button>
          <Button onClick={startCreating} className="gap-2">
            <Plus className="h-4 w-4" /> New test
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedControl
          label="Filter tests by status"
          value={examFilter}
          onChange={setExamFilter}
          options={[
            { value: 'all', label: `All ${filterCounts.all}` },
            { value: 'active', label: `Live ${filterCounts.active}` },
            { value: 'scheduled', label: `Scheduled ${filterCounts.scheduled}` },
            { value: 'draft', label: `Drafts ${filterCounts.draft}` },
            { value: 'completed', label: `Completed ${filterCounts.completed}` },
          ]}
        />
        <label className="relative block w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-orbit-muted" />
          <input
            type="search"
            value={examSearch}
            onChange={(event) => setExamSearch(event.target.value)}
            placeholder="Search tests"
            className="ui-input w-full pl-9"
          />
        </label>
      </div>

      {loadingExams ? (
        <div className="grid place-items-center py-16">
          <Spinner size="md" />
        </div>
      ) : examLoadError ? (
        <EmptyState
          icon={BookOpen}
          title="Tests unavailable"
          description="The test list or its activity counts could not be loaded. The list is not being shown as empty."
          action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void fetchExams()}>Retry</Button>}
        />
      ) : exams.length === 0 ? (
        <div className="py-16 text-center">
          <BookOpen aria-hidden="true" className="mx-auto mb-4 h-7 w-7 text-orbit-pine" />
          <h3 className="mb-1 font-display text-xl font-semibold text-orbit-ink">No tests yet</h3>
          <p className="mb-6 text-sm text-orbit-muted">Create your first test to share with students.</p>
          <button onClick={startCreating}
            className="ui-btn ui-btn--primary">
            <Plus className="w-4 h-4" /> Create Exam
          </button>
        </div>
      ) : visibleExams.length === 0 ? (
        <div className="ui-card px-6 py-14 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-orbit-muted" />
          <h2 className="mt-3 font-display text-xl font-semibold text-orbit-ink">No tests match this view</h2>
          <p className="mt-1 text-sm text-orbit-muted">Try another status or search term.</p>
        </div>
      ) : (
        <div className="border-y border-orbit-line">
          <div className="divide-y divide-orbit-line xl:hidden">
            {visibleExams.map((exam) => {
              const badge = statusBadge(exam.status);
              const scheduled = exam.scheduled_at ? new Date(exam.scheduled_at) : null;
              return <article key={exam.id} className="py-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => void handleEditExam(exam)} className="text-left font-semibold text-orbit-ink hover:text-orbit-pine focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orbit-pine">
                      {exam.title}
                    </button>
                    <p className="mt-0.5 text-sm text-orbit-muted">{exam.subject || 'Subject not set'}</p>
                  </div>
                  {renderExamActions(exam)}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 text-sm">
                  <div><dt className="text-xs text-orbit-muted">Batch</dt><dd className="mt-0.5 break-words text-orbit-ink">{batchLabelFor(exam)}</dd></div>
                  <div><dt className="text-xs text-orbit-muted">Date &amp; time</dt><dd className="mt-0.5 text-orbit-ink">{scheduled ? scheduled.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not scheduled'}</dd></div>
                  <div><dt className="text-xs text-orbit-muted">Duration</dt><dd className="mt-0.5 text-orbit-ink">{exam.duration_minutes} min</dd></div>
                  <div><dt className="text-xs text-orbit-muted">Questions · marks</dt><dd className="mt-0.5 text-orbit-ink">{exam.questionCount} · {exam.total_marks}</dd></div>
                  <div><dt className="text-xs text-orbit-muted">Status</dt><dd className="mt-1"><span className={`ui-pill ${badge.className}`}>{badge.label}</span></dd></div>
                  <div><dt className="text-xs text-orbit-muted">Submissions</dt><dd className="mt-0.5 text-orbit-ink">{exam.submissionCount}</dd></div>
                </dl>
              </article>;
            })}
          </div>

          <div className="hidden xl:block">
            <div className="overflow-x-auto">
              <table className="ui-table" aria-label="Tests">
              <thead><tr>
                <th scope="col">Test</th><th scope="col">Batch</th><th scope="col">Date &amp; time</th>
                <th scope="col">Duration</th><th scope="col">Q / Marks</th><th scope="col">Status</th>
                <th scope="col">Submitted</th><th scope="col"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {visibleExams.map((exam) => {
                  const badge = statusBadge(exam.status);
                  const scheduled = exam.scheduled_at ? new Date(exam.scheduled_at) : null;
                  return <tr key={exam.id}>
                    <td>
                      <button type="button" onClick={() => void handleEditExam(exam)} className="rounded text-left font-semibold text-orbit-ink hover:text-orbit-pine focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orbit-pine">
                        {exam.title}
                      </button>
                      <p className="mt-0.5 text-xs text-orbit-muted">{exam.subject || 'Subject not set'}</p>
                    </td>
                    <td>{batchLabelFor(exam)}</td>
                    <td>{scheduled ? scheduled.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—'}</td>
                    <td>{exam.duration_minutes} min</td>
                    <td>{exam.questionCount ?? 0} / {exam.total_marks}</td>
                    <td><span className={`ui-pill ${badge.className}`}>{badge.label}</span></td>
                    <td>{exam.submissionCount ?? 0}</td>
                    <td><div className="flex justify-end">{renderExamActions(exam)}</div></td>
                  </tr>;
                })}
              </tbody>
            </table>
            </div>
          </div>
          <p className="py-3 text-xs text-orbit-muted">Showing {visibleExams.length} of {exams.length} tests</p>
        </div>
      )}

      {activeModal === 'settings' && activeExam && (
        <UpdateSettingsModal
          exam={activeExam}
          batches={batches}
          onSave={handleUpdateSettings}
          onClose={() => { setActiveModal(null); setActiveExam(null); }}
        />
      )}

      {activeModal === 'regen-key' && activeExam && (
        <RegenKeyModal
          exam={activeExam}
          onSuccess={() => { setActiveModal(null); setActiveExam(null); fetchExams(); }}
          onClose={() => { setActiveModal(null); setActiveExam(null); }}
        />
      )}

      {activeModal === 'preview' && activeExam && (
        <ExamPreviewModal
          exam={activeExam}
          onClose={() => { setActiveModal(null); setActiveExam(null); }}
        />
      )}

      {activeModal === 'confirm-delete' && activeExam && (
        <ExamDeleteConfirmModal
          exam={activeExam}
          onConfirm={() => handleDelete(activeExam)}
          onClose={() => { setActiveModal(null); setActiveExam(null); }}
        />
      )}
    </div>
  );
}
