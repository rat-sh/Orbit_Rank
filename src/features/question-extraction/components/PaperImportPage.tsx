'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileUp, RotateCw, Save, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { useBatches } from '@/features/batch-manager/hooks/useBatches';
import { extractQuestionsFromFile } from '../services/extraction.service';
import type { ExtractedQuestion } from '../types/extraction.types';
import { supabase } from '@/shared/services/supabase-client';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Spinner } from '@/shared/components/ui/Spinner';

type ImportItem = { item_id: string; ordinal: number; question: ExtractedQuestion; issues: string[]; review_state: 'needs_review' | 'approved' | 'rejected' };
type ImportJob = { job_id: string; source_file_name: string; job_status: 'needs_review' | 'reviewed' | 'committed'; committed_exam_id: string | null; items: ImportItem[] };
type JobListRow = { job_id: string; source_file_name: string; job_status: string; item_count: number; approved_count: number; created_at: string; committed_exam_id: string | null };

const QUESTION_TYPES: ExtractedQuestion['question_type'][] = ['mcq', 'true_false', 'numerical', 'theoretical'];

export function PaperImportPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const { batches, loading: batchesLoading } = useBatches();
  const [jobs, setJobs] = useState<JobListRow[]>([]);
  const [job, setJob] = useState<ImportJob | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ExtractedQuestion>>({});
  const [loading, setLoading] = useState(true);
  const [reviewServiceAvailable, setReviewServiceAvailable] = useState<boolean | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [batchId, setBatchId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [duration, setDuration] = useState('60');
  const [manualGrading, setManualGrading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const selectedBatchId = batchId || batches[0]?.id || '';

  const loadJobs = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_teacher_paper_import_jobs');
    if (error) throw error;
    setJobs((data ?? []) as JobListRow[]);
    setReviewServiceAvailable(true);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try { await loadJobs(); }
      catch { if (active) { setReviewServiceAvailable(false); setErrorMessage('Persistent paper review is not available yet.'); } }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [loadJobs]);

  const loadJob = async (jobId: string) => {
    setErrorMessage('');
    try {
      const { data, error } = await supabase.rpc('get_teacher_paper_import_job', { p_job_id: jobId });
      if (error) throw error;
      const next = data as ImportJob;
      setJob(next);
      setDrafts(Object.fromEntries(next.items.map((item) => [item.item_id, item.question])));
      if (!examTitle) setExamTitle(next.source_file_name.replace(/\.[^.]+$/, '').slice(0, 120));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load this import.');
    }
  };

  const extractFile = async (file?: File) => {
    if (!file) return;
    if (reviewServiceAvailable !== true) return;
    if (file.size > 15 * 1024 * 1024) { toast.error('Choose a file up to 15 MB.'); return; }
    setExtracting(true); setErrorMessage('');
    try {
      const extracted = await extractQuestionsFromFile(file);
      if (extracted.questions.length > 200) throw new Error('This import exceeds the 200-question review limit.');
      const { data, error } = await supabase.rpc('create_paper_import_job', {
        p_source_file_name: file.name,
        p_questions: extracted.questions,
      });
      if (error) throw error;
      const jobId = String(data);
      await loadJobs();
      await loadJob(jobId);
      toast.success(`${extracted.questions.length} extracted questions saved for review. The source file was not retained.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not extract this paper.');
    } finally {
      setExtracting(false);
    }
  };

  const refreshJobs = async () => {
    setErrorMessage('');
    try {
      await loadJobs();
      setReviewServiceAvailable(true);
    } catch {
      setReviewServiceAvailable(false);
      setErrorMessage('Persistent paper review is not available yet.');
    }
  };

  const updateDraft = (itemId: string, patch: Partial<ExtractedQuestion>) => {
    setDrafts((all) => ({ ...all, [itemId]: { ...all[itemId], ...patch } }));
  };

  const saveReview = async (item: ImportItem, state: 'approved' | 'rejected' | 'needs_review') => {
    const question = drafts[item.item_id] ?? item.question;
    setSavingItem(item.item_id); setErrorMessage('');
    try {
      const { error } = await supabase.rpc('update_teacher_paper_import_item', {
        p_job_id: job!.job_id,
        p_item_id: item.item_id,
        p_review_state: state,
        p_question: question,
      });
      if (error) throw error;
      await loadJob(job!.job_id);
      await loadJobs();
      toast.success(state === 'approved' ? 'Question approved.' : state === 'rejected' ? 'Question excluded.' : 'Question returned to review.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save this review.');
    } finally {
      setSavingItem(null);
    }
  };

  const approvedCount = useMemo(() => job?.items.filter((item) => item.review_state === 'approved').length ?? 0, [job]);

  const createDraftExam = async () => {
    if (!job || !selectedBatchId || !examTitle.trim() || approvedCount === 0) return;
    setCommitting(true); setErrorMessage('');
    try {
      const { data, error } = await supabase.rpc('commit_teacher_paper_import', {
        p_job_id: job.job_id,
        p_batch_id: selectedBatchId,
        p_title: examTitle.trim(),
        p_subject: subject.trim() || null,
        p_duration_minutes: Number(duration),
        p_manual_grading_required: manualGrading,
      });
      if (error) throw error;
      const examId = String(data);
      await loadJobs();
      await loadJob(job.job_id);
      toast.success('Draft test created. It has not been published.');
      router.push(`/teacher/exams?created=${encodeURIComponent(examId)}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not create the draft test.');
    } finally {
      setCommitting(false);
    }
  };

  if (loading) return <div className="grid min-h-72 place-items-center"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-6">
      <Link className="ui-link inline-flex items-center gap-1 text-sm" href="/teacher/exams"><ArrowLeft className="h-4 w-4" /> Tests</Link>
      <PageHeader title="Import a question paper" description="Extract, review every question, then create an unpublished draft test." action={<><input ref={inputRef} className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,.doc,.docx" onChange={(event) => { void extractFile(event.target.files?.[0]); event.currentTarget.value = ''; }} /><Button disabled={reviewServiceAvailable !== true} loading={extracting} icon={<FileUp className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>Upload paper</Button></>} />
      <p className="rounded-lg border border-orbit-line bg-orbit-bg px-4 py-3 text-xs text-orbit-muted">Source files are sent to the existing extraction endpoint and are not kept in Orbit. The normalized question data is saved in a teacher-only review queue and expires after 30 days.</p>
      {reviewServiceAvailable === false && <div role="alert" className="rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">Persistent review is unavailable, so no file will be uploaded from this screen. Confirm the database connection, migration 36, and its authenticated RPC grants, then refresh this page.<p className="mt-2 text-xs">You can still extract questions directly into a new test from the question editor, without using the persistent review queue.</p><Button className="mt-3" size="sm" variant="secondary" icon={<RotateCw className="h-4 w-4" />} onClick={() => void refreshJobs()}>Check again</Button></div>}
      {errorMessage && reviewServiceAvailable !== false && <div role="alert" className="rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">{errorMessage}</div>}

      <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
        <Card padding={false}><CardHeader title="Import history" description="Recent extraction jobs" action={<Button size="sm" variant="ghost" icon={<RotateCw className="h-4 w-4" />} onClick={() => void refreshJobs()}>Refresh</Button>} />{jobs.length ? <div className="divide-y divide-orbit-line">{jobs.map((item) => <button key={item.job_id} type="button" onClick={() => void loadJob(item.job_id)} className={`w-full px-4 py-3 text-left transition hover:bg-orbit-bg ${job?.job_id === item.job_id ? 'bg-orbit-bg' : ''}`}><p className="truncate text-sm font-medium text-orbit-ink">{item.source_file_name}</p><p className="mt-1 flex items-center justify-between gap-2 text-xs text-orbit-muted"><span>{item.approved_count}/{item.item_count} approved</span><Badge size="sm" variant={item.job_status === 'committed' ? 'sage' : item.job_status === 'reviewed' ? 'pine' : 'saf'}>{item.job_status}</Badge></p><p className="mt-1 text-[11px] text-orbit-muted">{new Date(item.created_at).toLocaleDateString('en-IN')}</p></button>)}</div> : <div className="px-4 py-8 text-center text-sm text-orbit-muted">No paper imports yet.</div>}</Card>

        {job ? <div className="space-y-4">
          <Card padding={false}><CardHeader title={job.source_file_name} description={`${job.items.length} extracted questions · ${approvedCount} approved`} action={job.committed_exam_id ? <Badge size="sm" variant="sage">Draft created</Badge> : <Badge size="sm" variant={job.job_status === 'reviewed' ? 'pine' : 'saf'}>{job.job_status.replace('_', ' ')}</Badge>} />
            <div className="divide-y divide-orbit-line">{job.items.map((item) => {
              const question = drafts[item.item_id] ?? item.question;
              const readOnly = job.job_status === 'committed';
              return <article key={item.item_id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-orbit-ink">Question {item.ordinal}</h2><div className="flex items-center gap-2"><Badge size="sm" variant={item.review_state === 'approved' ? 'sage' : item.review_state === 'rejected' ? 'clay' : 'saf'}>{item.review_state.replace('_', ' ')}</Badge>{item.issues.length > 0 && <span className="text-xs text-orbit-clay-ink">{item.issues.join(' ')}</span>}</div></div>
                <label className="block text-sm font-medium text-orbit-ink">Question<textarea className="ui-input mt-1.5 min-h-20 w-full" maxLength={10000} disabled={readOnly} value={question.question_text} onChange={(event) => updateDraft(item.item_id, { question_text: event.target.value })} /></label>
                <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-medium text-orbit-ink">Type<select className="ui-input mt-1.5 w-full" disabled={readOnly} value={question.question_type} onChange={(event) => updateDraft(item.item_id, { question_type: event.target.value as ExtractedQuestion['question_type'] })}>{QUESTION_TYPES.map((type) => <option key={type} value={type}>{type.replace('_', ' ')}</option>)}</select></label><label className="text-sm font-medium text-orbit-ink">Marks<input className="ui-input mt-1.5 w-full" type="number" min="0.25" max="1000" step="0.25" disabled={readOnly} value={question.positive_marks || question.marks} onChange={(event) => { const value = Number(event.target.value); updateDraft(item.item_id, { marks: value, positive_marks: value }); }} /></label><label className="text-sm font-medium text-orbit-ink">Correct answer<input className="ui-input mt-1.5 w-full" maxLength={5000} disabled={readOnly} value={question.correct_answer} onChange={(event) => updateDraft(item.item_id, { correct_answer: event.target.value })} placeholder={question.question_type === 'theoretical' ? 'Optional model answer' : 'Required for objective questions'} /></label></div>
                {question.question_type === 'mcq' && <label className="block text-sm font-medium text-orbit-ink">Choices (one per line)<textarea className="ui-input mt-1.5 min-h-24 w-full" disabled={readOnly} value={question.options.join('\n')} onChange={(event) => updateDraft(item.item_id, { options: event.target.value.split('\n').slice(0, 10) })} /></label>}
                {!readOnly && <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="ghost" disabled={savingItem === item.item_id} icon={<XCircle className="h-4 w-4" />} onClick={() => void saveReview(item, 'rejected')}>Exclude</Button><Button size="sm" variant="secondary" disabled={savingItem === item.item_id} icon={<Save className="h-4 w-4" />} onClick={() => void saveReview(item, 'needs_review')}>Save changes</Button><Button size="sm" disabled={savingItem === item.item_id} icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => void saveReview(item, 'approved')}>Approve question</Button></div>}
              </article>;
            })}</div>
          </Card>

          {!job.committed_exam_id && <Card><CardHeader title="Create a draft test" description="Only approved questions are copied. This will not publish or schedule the test." /><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-orbit-ink">Batch<select className="ui-input mt-1.5 w-full" value={selectedBatchId} onChange={(event) => setBatchId(event.target.value)} disabled={batchesLoading || batches.length === 0}><option value="" disabled>Select a batch</option>{batches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></label><label className="text-sm font-medium text-orbit-ink">Test title<input className="ui-input mt-1.5 w-full" maxLength={120} value={examTitle} onChange={(event) => setExamTitle(event.target.value)} /></label><label className="text-sm font-medium text-orbit-ink">Subject<input className="ui-input mt-1.5 w-full" maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} /></label><label className="text-sm font-medium text-orbit-ink">Duration in minutes<input className="ui-input mt-1.5 w-full" type="number" min="1" max="480" value={duration} onChange={(event) => setDuration(event.target.value)} /></label></div><label className="mt-4 flex items-center gap-2 text-sm text-orbit-ink"><input type="checkbox" checked={manualGrading} onChange={(event) => setManualGrading(event.target.checked)} />Grade written answers manually before releasing results</label><div className="mt-4"><Button loading={committing} disabled={!selectedBatchId || !examTitle.trim() || approvedCount === 0 || job.items.some((item) => item.review_state === 'needs_review')} onClick={() => void createDraftExam()}>Create unpublished draft</Button></div></Card>}
        </div> : <Card><CardHeader title="Choose how to add a paper" description="Upload a document or image to begin extraction." /><div className="rounded-xl border border-dashed border-orbit-line bg-orbit-bg px-6 py-12 text-center"><FileUp className="mx-auto h-8 w-8 text-orbit-muted" /><p className="mt-3 text-sm font-medium text-orbit-ink">No import selected</p><p className="mt-1 text-xs text-orbit-muted">PDF, JPG, PNG, WebP, HEIC, DOC, or DOCX · up to 15 MB</p><Button className="mt-4" variant="secondary" loading={extracting} onClick={() => inputRef.current?.click()}>Choose file</Button></div></Card>}
      </div>
    </div>
  );
}
