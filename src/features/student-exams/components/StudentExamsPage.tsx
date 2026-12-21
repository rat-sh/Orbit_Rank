'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle, ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { supabase } from '@/shared/services/supabase-client';
import { useStudent } from '@/contexts/StudentContext';
import { calculateClockSnapshot, calculateRemainingSeconds, countAnswered } from '../utils/exam-utils';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Spinner } from '@/shared/components/ui/Spinner';

type ExamView = 'list' | 'instructions' | 'entry' | 'taking' | 'review' | 'submitted';

type SubmittedSummary = {
  title: string;
  score: number | null;
  totalMarks: number;
  submittedAt: string | null;
};

interface StudentExamRow {
  id: string;
  title: string;
  subject: string | null;
  duration_minutes: number;
  total_marks: number;
  scheduled_at: string | null;
  is_instant: boolean;
  manual_grading_required: boolean | null;
  instant_expires_at: string | null;
  ends_at: string | null;
  no_reverse_back: boolean;
  per_question_time_seconds: number | null;
  batch_name: string | null;
  status: string;
  submitted: boolean;
  total_score: number | null;
  attempt: { submitted_at: string | null; server_end_time: string } | null;
}

type StudentExamSource = Pick<
  StudentExamRow,
  'id' | 'title' | 'subject' | 'duration_minutes' | 'total_marks' | 'scheduled_at' | 'is_instant' |
  'instant_expires_at' | 'ends_at' | 'status'
> & {
  created_at: string;
  batch_name?: string | null;
  manual_grading_required?: boolean | null;
  no_reverse_back?: boolean | null;
  per_question_time_seconds?: number | null;
};

interface ExamQuestion {
  id: string;
  question_text: string;
  question_type: string;
  options: string[] | null;
  option_images?: (string | null)[] | null;
  question_image?: string | null;
  marks: number;
  positive_marks?: number;
  negative_marks?: number;
  section_title?: string | null;
}

const normalizeOptions = (options: unknown): string[] | null => {
  if (Array.isArray(options) && options.every((option): option is string => typeof option === 'string')) return options;
  if (typeof options !== 'string' || !options) return null;
  try {
    const parsed: unknown = JSON.parse(options);
    return Array.isArray(parsed) && parsed.every((option) => typeof option === 'string') ? parsed : null;
  } catch {
    return null;
  }
};

export function StudentExamsPage({ initialExamId }: { initialExamId?: string }) {
  const { student, loading: studentLoading } = useStudent();
  const router = useRouter();
  const [view, setView] = useState<ExamView>('list');
  const [exams, setExams] = useState<StudentExamRow[]>([]);
  const [hasActiveBatches, setHasActiveBatches] = useState(false);
  const [releaseViewsChecked, setReleaseViewsChecked] = useState(false);
  const [releaseViewsAvailable, setReleaseViewsAvailable] = useState(false);
  const [currentExam, setCurrentExam] = useState<StudentExamRow | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<SubmittedSummary | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [statusNow, setStatusNow] = useState(0);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [questionTimeRemaining, setQuestionTimeRemaining] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [restoredFromServer, setRestoredFromServer] = useState(false);
  const [tabNotice, setTabNotice] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);
  const [announcedTime, setAnnouncedTime] = useState('');
  const serverEndTimeRef = useRef<string | null>(null);
  const serverOffsetRef = useRef(0);
  const submittedRef = useRef(false);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const submissionIdRef = useRef<string | null>(null);
  const answersRef = useRef<Record<string, string>>({});
  const questionsRef = useRef<ExamQuestion[]>([]);
  const activeQuestionIndexRef = useRef(0);
  const timeRemainingRef = useRef(0);
  const questionTimeRemainingRef = useRef<number | null>(null);
  const questionTimesRef = useRef<Record<string, number>>({});
  const isSubmittingRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveFailureNotifiedRef = useRef(false);
  const tabSwitchLastAtRef = useRef(0);
  const hasShownTabNoticeRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const announceTimeIfThreshold = useCallback((seconds: number) => {
    if ([300, 60].includes(seconds)) setAnnouncedTime(`${Math.floor(seconds / 60)} minutes remaining`);
    if (seconds === 0) setAnnouncedTime('Time is up');
  }, []);

  const fetchExams = useCallback(async () => {
    if (studentLoading) return;
    setLoading(true);
    setLoadError(null);
    if (!student) {
      setExams([]);
      setLoading(false);
      return;
    }
    try {
      const { data: enrollmentData, error: enrollmentError } = await supabase
        .from('batch_enrollments')
        .select('batch_id')
        .eq('student_id', student.id)
        .eq('is_active', true);

      if (enrollmentError) throw new Error('Your batch enrollments could not be loaded. Try again.');
      if (!(enrollmentData ?? []).length) {
        setHasActiveBatches(false);
        setReleaseViewsChecked(false);
        setReleaseViewsAvailable(false);
        setExams([]);
        return;
      }
      setHasActiveBatches(true);

      const { error: releaseViewProbeError } = await supabase
        .from('student_answer_review_view')
        .select('submission_id, teacher_feedback')
        .limit(0);
      const canReadReleaseGatedViews = !releaseViewProbeError;
      setReleaseViewsChecked(true);
      setReleaseViewsAvailable(canReadReleaseGatedViews);

      const { data: examData, error: examError } = await supabase
        .from('student_exams_view')
        .select(canReadReleaseGatedViews
          ? 'id, title, subject, duration_minutes, total_marks, scheduled_at, is_instant, instant_expires_at, ends_at, batch_name, no_reverse_back, per_question_time_seconds, manual_grading_required, status, created_at'
          : 'id, title, subject, duration_minutes, total_marks, scheduled_at, is_instant, instant_expires_at, ends_at, no_reverse_back, per_question_time_seconds, status, created_at')
        .order('created_at', { ascending: false });
      if (examError) throw new Error('Tests could not be loaded. The student exam data service may be unavailable. Try again.');

      const visibleExams = (examData ?? []) as unknown as StudentExamSource[];
      if (!visibleExams.length) {
        setExams([]);
        return;
      }

      const [submissionResult, releasedResultsResult] = await Promise.all([
        supabase
          .from('exam_submissions')
          .select('exam_id, submitted_at, server_end_time')
          .eq('student_id', student.id)
          .in('exam_id', visibleExams.map((exam) => exam.id)),
        canReadReleaseGatedViews
          ? supabase
            .from('student_result_view')
            .select('exam_id, total_score')
            .in('exam_id', visibleExams.map((exam) => exam.id))
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (submissionResult.error) throw new Error('Your test progress could not be loaded. Try again.');
      if (releasedResultsResult.error) {
        setReleaseViewsAvailable(false);
      }

      const submissionsByExam = new Map((submissionResult.data ?? []).map((submission) => [submission.exam_id, submission]));
      const releasedScoresByExam = new Map((releasedResultsResult.error ? [] : releasedResultsResult.data ?? []).map((result) => [result.exam_id, result.total_score]));
      setExams(visibleExams.map((exam) => {
        const attempt = submissionsByExam.get(exam.id);
        return {
          ...exam,
          batch_name: 'batch_name' in exam ? exam.batch_name ?? null : null,
          manual_grading_required: 'manual_grading_required' in exam ? exam.manual_grading_required ?? null : null,
          no_reverse_back: exam.no_reverse_back ?? false,
          per_question_time_seconds: exam.per_question_time_seconds ?? null,
          submitted: Boolean(attempt?.submitted_at),
          total_score: releasedScoresByExam.get(exam.id) ?? null,
          attempt: attempt ? { submitted_at: attempt.submitted_at, server_end_time: attempt.server_end_time } : null,
        };
      }));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Tests could not be loaded. Try again.');
    } finally {
      setLoading(false);
    }
  }, [student, studentLoading]);

  const leaveExam = useCallback(() => {
    clearTimer();
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setView('list');
    setCurrentExam(null);
    setQuestions([]);
    questionsRef.current = [];
    submissionIdRef.current = null;
    serverEndTimeRef.current = null;
    setQuestionTimeRemaining(null);
    questionTimeRemainingRef.current = null;
    questionTimesRef.current = {};
    setSavedAt(null);
    setRestoredFromServer(false);
    setStartError(null);
  }, []);

  const persistAnswers = useCallback((answerSet: Record<string, string>) => {
    const submissionId = submissionIdRef.current;
    if (!submissionId) return Promise.resolve();
    if (!submittedRef.current) setSaveStatus('saving');

    const answerPayload = Object.entries(answerSet).map(([question_id, student_answer]) => ({
      question_id,
      student_answer,
    }));
    const saveWithRetry = async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { error } = await supabase.rpc('save_exam_answers', {
          p_submission_id: submissionId,
          p_answers: answerPayload,
        });
        if (!error) {
          saveFailureNotifiedRef.current = false;
          void supabase.rpc('record_exam_heartbeat', {
            p_submission_id: submissionId,
            p_has_saved_answer: true,
          });
          if (!submittedRef.current) {
            setSaveStatus('saved');
            setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }));
          }
          return;
        }
        if (attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)));
        }
      }

      if (!submittedRef.current) {
        setSaveStatus('error');
      }
      if (!submittedRef.current && !saveFailureNotifiedRef.current) {
        saveFailureNotifiedRef.current = true;
        toast.error('Answers could not be saved yet. Keep this exam open and try again.');
      }
    };

    const queuedSave = saveQueueRef.current.then(saveWithRetry, saveWithRetry);
    saveQueueRef.current = queuedSave.then(() => undefined, () => undefined);
    return queuedSave;
  }, []);

  const submitExam = useCallback(async (exam: StudentExamRow, answerSet = answersRef.current) => {
    if (isSubmittingRef.current) return;
    const submissionId = submissionIdRef.current;
    if (!submissionId) return;

    isSubmittingRef.current = true;
    setSubmitError(false);
    setSubmitting(true);
    clearTimer();
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    await persistAnswers(answerSet);
    await saveQueueRef.current;
    const answerPayload = questionsRef.current.map((question) => ({
      question_id: question.id,
      student_answer: answerSet[question.id] ?? '',
    }));
    let error: { message: string } | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const result = await supabase.rpc('submit_exam', { p_submission_id: submissionId, p_answers: answerPayload });
      error = result.error;
      if (!error) break;
      if (attempt < 3) await new Promise((resolve) => window.setTimeout(resolve, 1_000 * (2 ** attempt)));
    }

    if (error) {
      setSubmitError(true);
      isSubmittingRef.current = false;
      setSubmitting(false);
      return;
    }

    submittedRef.current = true;
    setSubmitError(false);
    let releasedScore: number | null = null;
    if (releaseViewsAvailable) {
      const { data: releasedResult, error: releasedResultError } = await supabase
        .from('student_result_view')
        .select('total_score')
        .eq('exam_id', exam.id)
        .maybeSingle();
      if (!releasedResultError && typeof releasedResult?.total_score === 'number') releasedScore = releasedResult.total_score;
    }
    toast.success(releasedScore === null ? 'Test submitted. Your result will appear when it is released.' : 'Test submitted. Your released result is now available.');
    const { data: savedSubmission, error: savedSubmissionError } = await supabase
      .from('exam_submissions')
      .select('submitted_at')
      .eq('id', submissionId)
      .eq('student_id', student?.id ?? '')
      .maybeSingle();
    setSubmittedSummary({
      title: exam.title,
      score: releasedScore,
      totalMarks: exam.total_marks,
      submittedAt: savedSubmissionError ? null : savedSubmission?.submitted_at ?? null,
    });
    leaveExam();
    setView('submitted');
    isSubmittingRef.current = false;
    setSubmitting(false);
    void fetchExams();
  }, [fetchExams, leaveExam, persistAnswers, releaseViewsAvailable, student?.id]);

  useEffect(() => {
    const initialFetch = window.setTimeout(() => { void fetchExams(); }, 0);
    return () => window.clearTimeout(initialFetch);
  }, [fetchExams]);

  useEffect(() => {
    const refreshStatusClock = () => setStatusNow(Date.now());
    const initialRefresh = window.setTimeout(refreshStatusClock, 0);
    const interval = window.setInterval(refreshStatusClock, 15_000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (view !== 'taking') return;
    const recordHeartbeat = () => {
      const submissionId = submissionIdRef.current;
      if (!submissionId || submittedRef.current) return;
      void supabase.rpc('record_exam_heartbeat', {
        p_submission_id: submissionId,
        p_has_saved_answer: false,
      });
    };
    recordHeartbeat();
    const interval = window.setInterval(recordHeartbeat, 15_000);
    return () => window.clearInterval(interval);
  }, [view]);

  useEffect(() => () => clearTimer(), []);

  useEffect(() => {
    if (!submitDialogOpen) return;
    const dialog = dialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>('button:not([disabled])');
    focusable?.[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSubmitDialogOpen(false);
        submitButtonRef.current?.focus();
      } else if (event.key === 'Tab' && focusable?.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [submitDialogOpen]);

  useEffect(() => {
    if (view !== 'taking' || !submissionIdRef.current) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') {
        if (!hasShownTabNoticeRef.current) {
          hasShownTabNoticeRef.current = true;
          setTabNotice(true);
        }
        const endTime = serverEndTimeRef.current;
        if (endTime) {
          const remaining = calculateRemainingSeconds(endTime, Date.now(), serverOffsetRef.current);
          setTimeRemaining(remaining);
          announceTimeIfThreshold(remaining);
        }
        return;
      }

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void persistAnswers(answersRef.current);

      const now = Date.now();
      if (now - tabSwitchLastAtRef.current < 1_500) return;
      tabSwitchLastAtRef.current = now;
      const submissionId = submissionIdRef.current;
      if (submissionId) {
        void supabase.rpc('record_tab_switch', { p_submission_id: submissionId });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [announceTimeIfThreshold, persistAnswers, view]);

  useEffect(() => {
    if (view !== 'taking' || !currentExam || !questions.length || timerRef.current) return;

    timerRef.current = setInterval(() => {
      const endTime = serverEndTimeRef.current;
      const nextOverallTime = endTime
        ? calculateRemainingSeconds(endTime, Date.now(), serverOffsetRef.current)
        : 0;
      timeRemainingRef.current = nextOverallTime;
      setTimeRemaining(nextOverallTime);
      announceTimeIfThreshold(nextOverallTime);
      if (nextOverallTime === 0) {
        clearTimer();
        void submitExam(currentExam, answersRef.current);
        return;
      }

      if (!currentExam.per_question_time_seconds || questionTimeRemainingRef.current === null) return;
      const activeQuestion = questionsRef.current[activeQuestionIndexRef.current];
      if (!activeQuestion) return;
      const nextQuestionTime = (questionTimesRef.current[activeQuestion.id] ?? questionTimeRemainingRef.current) - 1;
      if (nextQuestionTime > 0) {
        questionTimesRef.current[activeQuestion.id] = nextQuestionTime;
        questionTimeRemainingRef.current = nextQuestionTime;
        setQuestionTimeRemaining(nextQuestionTime);
        return;
      }

      const nextQuestionIndex = activeQuestionIndexRef.current + 1;
      if (nextQuestionIndex >= questionsRef.current.length) {
        clearTimer();
        void submitExam(currentExam, answersRef.current);
        return;
      }

      activeQuestionIndexRef.current = nextQuestionIndex;
      setActiveQuestionIndex(nextQuestionIndex);
      const submissionId = submissionIdRef.current;
      if (submissionId) sessionStorage.setItem(`exam-question-index:${submissionId}`, String(nextQuestionIndex));
      const nextQuestion = questionsRef.current[nextQuestionIndex];
      const nextQuestionTimeRemaining = questionTimesRef.current[nextQuestion.id] ?? currentExam.per_question_time_seconds;
      questionTimeRemainingRef.current = nextQuestionTimeRemaining;
      setQuestionTimeRemaining(nextQuestionTimeRemaining);
    }, 1_000);

    return clearTimer;
  }, [announceTimeIfThreshold, currentExam, questions.length, submitExam, view]);

  useEffect(() => {
    if (view !== 'taking' || !serverEndTimeRef.current) return;
    const resyncClock = async () => {
      const { data } = await supabase.rpc('server_time');
      if (typeof data === 'string') {
        serverOffsetRef.current = new Date(data).getTime() - Date.now();
        const endTime = serverEndTimeRef.current;
        if (endTime) {
          const remaining = calculateRemainingSeconds(endTime, Date.now(), serverOffsetRef.current);
          setTimeRemaining(remaining);
          announceTimeIfThreshold(remaining);
        }
      }
    };
    const interval = window.setInterval(() => { void resyncClock(); }, 60_000);
    return () => window.clearInterval(interval);
  }, [announceTimeIfThreshold, view]);

  const getStatus = (exam: StudentExamRow) => {
    if (exam.submitted) return 'completed';
    if (exam.attempt?.server_end_time) {
      return new Date(exam.attempt.server_end_time).getTime() > statusNow ? 'in-progress' : 'expired';
    }
    if (exam.ends_at && new Date(exam.ends_at).getTime() < statusNow) return 'expired';
    if (exam.status && !['scheduled', 'active'].includes(exam.status)) return 'expired';
    if (exam.is_instant) {
      if (exam.instant_expires_at && new Date(exam.instant_expires_at).getTime() < statusNow) return 'expired';
      return 'ready';
    }
    if (!exam.scheduled_at) return 'ready';
    if (new Date(exam.scheduled_at).getTime() > statusNow) return 'upcoming';
    return 'ready';
  };

  const startExam = async (exam: StudentExamRow) => {
    if (!student) return;
    setStarting(true);
    setStartError(null);
    let attemptCreated = false;
    try {
      const { data: startData, error: startError } = await supabase.rpc('start_exam', { p_exam_id: exam.id });
      const started = Array.isArray(startData) ? startData[0] : null;
      if (startError || !started || typeof started.submission_id !== 'string' || typeof started.server_end_time !== 'string') {
        throw new Error(startError?.message ?? 'Could not start this test. Refresh the page and try again.');
      }
      attemptCreated = true;
      const activeExam = { ...exam, attempt: { submitted_at: null, server_end_time: started.server_end_time } };
      setCurrentExam(activeExam);
      setExams((current) => current.map((item) => item.id === exam.id ? activeExam : item));

      const { data: questionData, error: questionError } = await supabase
        .from('student_questions_view')
        .select('id, exam_id, question_text, question_type, options, option_images, question_image, marks, positive_marks, negative_marks, section_title')
        .eq('exam_id', exam.id)
        .order('order_index');
      if (questionError) throw new Error('Your attempt is active, but its questions could not be loaded. Retry now to restore the same attempt. The server timer continues while it is active.');
      if (!questionData?.length) throw new Error('Your attempt is active, but no questions are available to this attempt. Contact your teacher; do not start another attempt.');

      const parsedQuestions: ExamQuestion[] = questionData.map((question) => ({
        id: question.id,
        question_text: question.question_text,
        question_type: question.question_type,
        options: normalizeOptions(question.options),
        option_images: Array.isArray(question.option_images) ? question.option_images.filter((image): image is string | null => typeof image === 'string' || image === null) : null,
        question_image: question.question_image,
        marks: question.marks,
        positive_marks: question.positive_marks,
        negative_marks: question.negative_marks,
        section_title: question.section_title,
      }));
      const { data: serverTime, error: serverTimeError } = await supabase.rpc('server_time');
      if (serverTimeError || typeof serverTime !== 'string') throw new Error('The server clock could not be confirmed. Retry to continue with an accurate test timer.');
      const clockSnapshot = calculateClockSnapshot(typeof serverTime === 'string' ? serverTime : null, started.server_end_time);
      const { data: savedAnswerData, error: savedAnswerError } = await supabase
        .from('submission_answers')
        .select('question_id, student_answer')
        .eq('submission_id', started.submission_id);
      if (savedAnswerError) throw new Error('Saved answers could not be restored. Retry now to continue the same attempt.');

      const restoredAnswers: Record<string, string> = {};
      for (const savedAnswer of savedAnswerData ?? []) {
        if (typeof savedAnswer.student_answer === 'string') restoredAnswers[savedAnswer.question_id] = savedAnswer.student_answer;
      }

      submissionIdRef.current = started.submission_id;
      serverEndTimeRef.current = started.server_end_time;
      serverOffsetRef.current = clockSnapshot.serverOffsetMs;
      submittedRef.current = false;
      questionsRef.current = parsedQuestions;
      answersRef.current = restoredAnswers;
      saveFailureNotifiedRef.current = false;
      tabSwitchLastAtRef.current = 0;
      const questionStorageKey = `exam-question-index:${started.submission_id}`;
      const storedIndex = Number(sessionStorage.getItem(questionStorageKey) ?? 0);
      const restoredIndex = Number.isInteger(storedIndex) ? Math.min(Math.max(storedIndex, 0), parsedQuestions.length - 1) : 0;
      activeQuestionIndexRef.current = restoredIndex;
      timeRemainingRef.current = clockSnapshot.remainingSeconds;
      questionTimeRemainingRef.current = exam.per_question_time_seconds;
      questionTimesRef.current = Object.fromEntries(parsedQuestions.map((question) => [question.id, exam.per_question_time_seconds ?? 0]));
      setCurrentExam(activeExam);
      setQuestions(parsedQuestions);
      setAnswers(restoredAnswers);
      setActiveQuestionIndex(restoredIndex);
      setTimeRemaining(clockSnapshot.remainingSeconds);
      setQuestionTimeRemaining(exam.per_question_time_seconds);
      setSavedAt(null);
      setRestoredFromServer(true);
      setView('taking');
    } catch (error) {
      setStartError(error instanceof Error ? error.message : 'Could not open this test. Try again.');
      if (!attemptCreated) toast.error('This test could not be started.');
    } finally {
      setStarting(false);
    }
  };

  const openInstructions = useCallback((exam: StudentExamRow) => {
    setCurrentExam(exam);
    setView('instructions');
  }, []);

  useEffect(() => {
    if (!initialExamId || loading) return;
    const requestedExam = exams.find((exam) => exam.id === initialExamId);
    if (!requestedExam) return;
    const openRequestedExam = window.setTimeout(() => openInstructions(requestedExam), 0);
    return () => window.clearTimeout(openRequestedExam);
  }, [exams, initialExamId, loading, openInstructions]);

  const returnToTestList = () => {
    setView('list');
    setCurrentExam(null);
    setSubmittedSummary(null);
    void fetchExams();
    if (initialExamId) router.replace('/student/exams', { scroll: false });
  };

  const setAnswer = (questionId: string, answer: string) => {
    const updated = { ...answersRef.current, [questionId]: answer };
    answersRef.current = updated;
    setAnswers(updated);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistAnswers(updated);
    }, 2_000);
  };

  const goToQuestion = (nextIndex: number) => {
    if (!currentExam || nextIndex < 0 || nextIndex >= questions.length) return;
    if (currentExam.no_reverse_back && nextIndex < activeQuestionIndexRef.current) return;
    activeQuestionIndexRef.current = nextIndex;
    setActiveQuestionIndex(nextIndex);
    const submissionId = submissionIdRef.current;
    if (submissionId) sessionStorage.setItem(`exam-question-index:${submissionId}`, String(nextIndex));
    if (currentExam.per_question_time_seconds) {
      const nextQuestionTime = questionTimesRef.current[questions[nextIndex].id] ?? currentExam.per_question_time_seconds;
      questionTimeRemainingRef.current = nextQuestionTime;
      setQuestionTimeRemaining(nextQuestionTime);
    }
  };

  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;

  if (view === 'entry' && currentExam) {
    const status = getStatus(currentExam);
    const canStart = status === 'ready' || status === 'in-progress';
    const opensAt = currentExam.scheduled_at
      ? new Date(currentExam.scheduled_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
      : 'Available now';
    const entryRows = [
      { label: 'Student', value: student?.full_name || 'Signed-in student' },
      { label: 'Batch', value: currentExam.batch_name ?? 'Batch details unavailable' },
      { label: 'Test', value: currentExam.title },
      { label: 'Availability', value: status === 'ready' ? 'Open now' : status === 'in-progress' ? 'Attempt in progress' : status === 'upcoming' ? opensAt : status === 'completed' ? 'Already submitted' : 'Window closed' },
      { label: 'Duration', value: `${currentExam.duration_minutes} minutes` },
      { label: 'Total marks', value: String(currentExam.total_marks) },
    ];

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-orbit-muted">Exam entry</p>
            <h1 className="mt-1 font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Check your test details</h1>
            <p className="mt-1 text-sm text-orbit-muted">Your signed-in account and current test access are used for this check.</p>
          </div>
          <Badge variant={canStart ? 'sage' : status === 'upcoming' ? 'saf' : 'clay'}>{canStart ? 'Ready to continue' : status === 'upcoming' ? 'Not open yet' : status === 'completed' ? 'Submitted' : 'Unavailable'}</Badge>
        </header>

        <Card padding={false}>
          <CardHeader title={currentExam.title} description={currentExam.subject || 'Subject not set'} />
          <dl className="divide-y divide-orbit-line px-5 pb-2">
            {entryRows.map(({ label, value }) => <div className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm" key={label}><dt className="text-orbit-muted">{label}</dt><dd className="text-right font-medium text-orbit-ink">{value}</dd></div>)}
          </dl>
        </Card>

        <div className="rounded-lg bg-orbit-bg px-4 py-4">
          <p className="text-sm font-semibold text-orbit-ink">Ticket and lobby</p>
          <p className="mt-1 text-sm leading-relaxed text-orbit-muted">A separate hall ticket or waiting-room admission is not configured for this test, so Orbit has not generated a ticket number or QR code. The server still checks your access and the test window when you continue.</p>
        </div>

        {startError && <p role="alert" className="rounded-md bg-orbit-clay-bg p-3 text-sm text-orbit-clay-ink">{startError}</p>}
        <div className="flex flex-wrap justify-between gap-3">
          <Button variant="secondary" onClick={() => setView('instructions')}>Back to instructions</Button>
          <Button disabled={!canStart} loading={starting} onClick={() => void startExam(currentExam)}>{status === 'in-progress' ? 'Resume test' : status === 'ready' ? 'Start test' : status === 'upcoming' ? 'Not open yet' : 'Test unavailable'}</Button>
        </div>
      </div>
    );
  }

  if (view === 'instructions' && currentExam) {
    const status = getStatus(currentExam);
    const opensAt = currentExam.scheduled_at
      ? new Date(currentExam.scheduled_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
      : 'Ready when your teacher opens the test';
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">{currentExam.title}</h1>
            <p className="mt-1 text-sm text-orbit-muted">{currentExam.batch_name ?? 'Batch details unavailable'}{currentExam.subject ? ' · ' + currentExam.subject : ''}</p>
          </div>
          <Badge variant={status === 'ready' ? 'sage' : status === 'in-progress' ? 'pine' : status === 'completed' || status === 'expired' ? 'clay' : 'saf'}>{status === 'ready' ? 'Ready' : status === 'in-progress' ? 'In progress' : status === 'upcoming' ? 'Scheduled' : status === 'completed' ? 'Submitted' : 'Closed'}</Badge>
        </header>
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card padding={false}>
            <CardHeader title="Before you begin" description="Read the test details before starting the timer." />
            <div className="divide-y divide-orbit-line px-5">
              <div className="flex gap-4 py-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orbit-pine text-xs font-semibold text-orbit-on-primary">1</span><div><p className="font-medium text-orbit-ink">{currentExam.duration_minutes} minutes</p><p className="mt-1 text-sm text-orbit-muted">The timer starts when you begin. Your progress is saved as you answer.</p></div></div>
              <div className="flex gap-4 py-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orbit-pine text-xs font-semibold text-orbit-on-primary">2</span><div><p className="font-medium text-orbit-ink">{currentExam.total_marks} marks</p><p className="mt-1 text-sm text-orbit-muted">Marks for each question are shown while you take the test.</p></div></div>
              <div className="flex gap-4 py-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orbit-pine text-xs font-semibold text-orbit-on-primary">3</span><div><p className="font-medium text-orbit-ink">Answers save automatically</p><p className="mt-1 text-sm text-orbit-muted">If your connection drops, saved answers sync when you reconnect.</p></div></div>
              <div className="flex gap-4 py-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orbit-pine text-xs font-semibold text-orbit-on-primary">4</span><div><p className="font-medium text-orbit-ink">{currentExam.no_reverse_back ? 'You cannot return to earlier questions' : 'You can review answers before submitting'}</p><p className="mt-1 text-sm text-orbit-muted">Check your choices before you finish the test.</p></div></div>
              <div className="flex gap-4 py-4"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orbit-pine text-xs font-semibold text-orbit-on-primary">5</span><div><p className="font-medium text-orbit-ink">What is recorded</p><p className="mt-1 text-sm text-orbit-muted">Tab switches and leaving full screen may be noted for your teacher. No camera or microphone is used.</p></div></div>
            </div>
          </Card>
          <Card padding={false} tone="tint">
            <CardHeader title={status === 'in-progress' ? 'Continue your test' : 'Ready when you are'} />
            <div className="space-y-4 px-5 pb-5">
              <p className="font-mono text-3xl font-semibold text-orbit-ink">{status === 'ready' ? 'Ready' : status === 'in-progress' ? 'In progress' : status === 'upcoming' ? opensAt : status === 'completed' ? 'Submitted' : 'Window closed'}</p>
              <p className="text-sm text-orbit-muted">{opensAt}</p>
              {startError && <p role="alert" className="rounded-md bg-orbit-clay-bg p-3 text-sm text-orbit-clay-ink">{startError}</p>}
              {status === 'ready' || status === 'in-progress' ? <Button onClick={() => setView('entry')} loading={starting} className="w-full">Continue to entry</Button> : status === 'completed' ? <Link className="ui-btn ui-btn--secondary w-full" href="/student/results">View submitted results</Link> : <Button disabled className="w-full">{status === 'upcoming' ? 'Not open yet' : 'Test unavailable'}</Button>}
              <Button variant="ghost" className="w-full" onClick={returnToTestList}>Back to tests</Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (view === 'review' && currentExam) {
    const unanswered = questions.filter((question) => !(answers[question.id] ?? '').trim()).length;
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <header>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Review your test</h1>
          <p className="mt-1 text-sm text-orbit-muted">{currentExam.title} · {countAnswered(answers)} of {questions.length} answered</p>
        </header>
        <Card padding={false}>
          <CardHeader title="Before you submit" description={unanswered ? unanswered + (unanswered === 1 ? ' question is' : ' questions are') + ' unanswered.' : 'All questions have an answer.'} />
          <div className="divide-y divide-orbit-line">
            {questions.map((question, index) => {
              const answer = (answers[question.id] ?? '').trim();
              return <div key={question.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold tracking-wide text-orbit-muted">Question {index + 1}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-orbit-ink">{question.question_text}</p>
                  <p className="mt-1 text-xs text-orbit-muted">{answer || 'Not answered'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={answer ? 'sage' : 'clay'} size="sm">{answer ? 'Answered' : 'Unanswered'}</Badge>
                  <Button variant="secondary" size="sm" onClick={() => { setView('taking'); goToQuestion(index); }}>Review</Button>
                </div>
              </div>;
            })}
          </div>
        </Card>
        <div className="flex flex-wrap justify-between gap-3">
          <Button variant="secondary" onClick={() => setView('taking')}>Return to test</Button>
          <Button onClick={() => setSubmitDialogOpen(true)}>Submit test</Button>
        </div>
        {submitDialogOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation"><div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="submit-dialog-title" aria-describedby="submit-dialog-description" className="ui-card--dialog w-full max-w-md p-6"><h2 id="submit-dialog-title" className="font-display text-lg font-semibold text-orbit-ink">Submit test?</h2><p id="submit-dialog-description" className="mt-2 text-sm text-orbit-muted">{unanswered} {unanswered === 1 ? 'question is' : 'questions are'} unanswered.</p><div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => setSubmitDialogOpen(false)}>Keep working</Button><Button onClick={() => { setSubmitDialogOpen(false); void submitExam(currentExam); }}>Submit test</Button></div></div></div>}
      </div>
    );
  }

  if (view === 'submitted' && submittedSummary) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <Badge variant="sage">Submitted</Badge>
          <h1 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Test submitted</h1>
          <p className="mt-1 text-sm text-orbit-muted">{submittedSummary.title}{submittedSummary.submittedAt ? ` · ${new Date(submittedSummary.submittedAt).toLocaleString('en-IN')}` : ''}</p>
        </header>
        <Card padding={false} tone="sage">
          <CardHeader title="Your answers are saved" description="You can review your result once it is available." />
          <div className="px-5 pb-5">
            {submittedSummary.score !== null ? <p className="font-display text-3xl font-semibold text-orbit-ink">{submittedSummary.score} <span className="text-lg font-normal text-orbit-muted">/ {submittedSummary.totalMarks}</span></p> : <p className="text-sm text-orbit-muted">Your result and answer review will appear here when the release-gated results are available.</p>}
          </div>
        </Card>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={returnToTestList}>Back to tests</Button>
          <Link className="ui-btn ui-btn--primary" href="/student/results">View results</Link>
        </div>
      </div>
    );
  }

  if (view === 'taking' && currentExam && questions.length) {
    const question = questions[activeQuestionIndex];
    const canGoBack = activeQuestionIndex > 0 && !currentExam.no_reverse_back;
    const canGoForward = activeQuestionIndex < questions.length - 1;
    const unanswered = questions.length - countAnswered(answers);
    return (
        <div className="mx-auto max-w-4xl space-y-6">
        <div className="sticky top-0 z-10 border-b border-orbit-line bg-orbit-bg/95 p-3 backdrop-blur sm:p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-semibold text-orbit-ink">{currentExam.title}</h2>
              <p className="text-sm text-orbit-muted">Question {activeQuestionIndex + 1} of {questions.length}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-right sm:justify-end sm:gap-5">
              {questionTimeRemaining !== null && <div><p className="text-xs text-orbit-muted">This question</p><p className="font-mono text-lg font-semibold text-orbit-pine">{formatTime(questionTimeRemaining)}</p></div>}
              <div><p className="text-xs text-orbit-muted">Time remaining</p><p className="font-mono text-2xl font-semibold text-orbit-ink">{formatTime(timeRemaining)}</p></div>
              <button ref={submitButtonRef} onClick={() => setView('review')} disabled={submitting} className="ui-btn ui-btn--primary ui-btn--sm"><CheckCircle className="h-4 w-4" />{submitting ? 'Submitting…' : 'Review & submit'}</button>
            </div>
          </div>
        </div>

        <p role="status" aria-live="polite" className="sr-only">{announcedTime}</p>
        {timeRemaining < 300 && timeRemaining > 0 && <p className="flex items-center gap-2 rounded-md bg-orbit-saf-bg p-3 text-sm text-orbit-saf-ink"><TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />Less than five minutes remain.</p>}
        {timeRemaining === 0 && <p className="rounded-md bg-orbit-clay-bg p-3 text-sm font-medium text-orbit-clay-ink">Time is up — submitting</p>}
        {tabNotice && <p role="status" className="rounded-md bg-orbit-saf-bg p-3 text-sm text-orbit-saf-ink">Leaving this tab is recorded.</p>}
        {submitError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-clay-bg p-3 text-sm text-orbit-clay-ink"><span>Could not submit. Retry.</span><Button variant="danger" size="sm" onClick={() => void submitExam(currentExam)} disabled={submitting}>Retry</Button></div>}

        <nav className="space-y-3" aria-label="Question navigation">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-orbit-ink">Questions</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-orbit-muted" aria-label="Question status key">
              <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-orbit-primary" aria-hidden="true" />Current</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-orbit-sage" aria-hidden="true" />Answered</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-orbit-track" aria-hidden="true" />Not answered</span>
            </div>
          </div>
          <div className="question-palette">
          {questions.map((item, index) => {
            const answered = (answers[item.id] ?? '').trim().length > 0;
            const current = index === activeQuestionIndex;
            const locked = currentExam.no_reverse_back && index < activeQuestionIndex;
            return <button key={item.id} type="button" onClick={() => goToQuestion(index)} disabled={submitting || locked} aria-current={current ? 'step' : undefined} aria-label={`Question ${index + 1}, ${current ? 'current' : answered ? 'answered' : 'unanswered'}${locked ? ', locked' : ''}`} title={`Question ${index + 1}${locked ? ' · locked' : ''}`} data-state={answered ? 'answered' : 'unanswered'} className="question-palette__item">{String(index + 1).padStart(2, '0')}</button>;
          })}
          </div>
        </nav>

        <section className="border-y border-orbit-line py-5 sm:py-7">
          {question.section_title && <p className="mb-3 text-sm font-semibold text-orbit-pine">{question.section_title}</p>}
          <div className="mb-4 flex items-start gap-3">
            <span className="shrink-0 font-mono text-xs font-semibold text-orbit-pine">{String(activeQuestionIndex + 1).padStart(2, '0')}</span>
            <div className="flex-1"><p className="mb-1 text-orbit-ink">{question.question_text}</p>{question.question_image && <img src={question.question_image} alt="Question image; activate to zoom" role="button" tabIndex={0} onClick={() => setZoomedImage(question.question_image ?? null)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setZoomedImage(question.question_image ?? null); } }} className="mt-2 max-h-48 cursor-zoom-in rounded-md object-contain" />}<p className="mt-1 text-xs text-orbit-muted">+{question.positive_marks ?? question.marks}{(question.negative_marks ?? 0) > 0 ? ` / −${question.negative_marks}` : ''}</p></div>
          </div>

          {question.question_type === 'mcq' && question.options && <div className="divide-y divide-orbit-line">{question.options.map((option, optionIndex) => { const imageUrl = question.option_images?.[optionIndex]; return <label key={optionIndex} className={`flex cursor-pointer items-center gap-3 py-3 transition-colors ${answers[question.id] === option ? 'text-orbit-pine' : 'text-orbit-ink hover:text-orbit-pine'}`}><input type="radio" name={`q-${question.id}`} value={option} checked={answers[question.id] === option} onChange={() => setAnswer(question.id, option)} className="h-4 w-4 shrink-0 accent-[var(--orbit-primary)]" />{imageUrl ? <img src={imageUrl} alt="Option image; activate to zoom" role="button" tabIndex={0} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setZoomedImage(imageUrl); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); setZoomedImage(imageUrl); } }} className="h-14 cursor-zoom-in rounded object-contain" /> : <span className="text-sm">{option}</span>}</label>; })}</div>}
          {question.question_type === 'true_false' && <div className="divide-y divide-orbit-line">{['True', 'False'].map((option) => <label key={option} className={`flex cursor-pointer items-center gap-3 py-3 ${answers[question.id] === option ? 'text-orbit-pine' : 'text-orbit-ink'}`}><input type="radio" name={`q-${question.id}`} checked={answers[question.id] === option} onChange={() => setAnswer(question.id, option)} className="h-4 w-4 accent-[var(--orbit-primary)]" /><span className="text-sm">{option}</span></label>)}</div>}
          {question.question_type === 'numerical' && <input type="text" aria-label={`Answer to question ${activeQuestionIndex + 1}`} value={answers[question.id] ?? ''} onChange={(event) => setAnswer(question.id, event.target.value)} placeholder="Enter your answer" className="ui-input w-full" />}
          {question.question_type === 'theoretical' && <textarea aria-label={`Answer to question ${activeQuestionIndex + 1}`} value={answers[question.id] ?? ''} onChange={(event) => setAnswer(question.id, event.target.value)} placeholder="Write your answer…" rows={5} className="ui-input w-full" />}
        </section>

        <div className="flex items-center justify-between gap-3 border-t border-orbit-line py-4">
          <button onClick={() => goToQuestion(activeQuestionIndex - 1)} disabled={!canGoBack || submitting} className="ui-btn ui-btn--secondary ui-btn--sm disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Back</button>
          <div className="text-center"><p className="text-sm text-orbit-ink">Answered: {countAnswered(answers)} / {questions.length}</p><p role="status" aria-live="polite" className="mt-1 text-xs text-orbit-muted">{saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? <button onClick={() => void persistAnswers(answersRef.current)} className="text-orbit-clay-ink underline">Not saved, retry</button> : savedAt ? `Saved at ${savedAt}` : restoredFromServer ? 'Saved answers restored' : 'Not saved yet'}</p></div>
          {canGoForward ? <button onClick={() => goToQuestion(activeQuestionIndex + 1)} disabled={submitting} className="ui-btn ui-btn--primary ui-btn--sm"><span>Next</span><ChevronRight className="h-4 w-4" /></button> : <span className="text-sm text-orbit-muted">Last question</span>}
        </div>
        {submitDialogOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" role="presentation"><div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="submit-dialog-title" aria-describedby="submit-dialog-description" className="ui-card--dialog w-full max-w-md p-6"><h2 id="submit-dialog-title" className="font-display text-lg font-semibold text-orbit-ink">Submit test?</h2><p id="submit-dialog-description" className="mt-2 text-sm text-orbit-muted">{unanswered} {unanswered === 1 ? 'question is' : 'questions are'} unanswered.</p><div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => { setSubmitDialogOpen(false); submitButtonRef.current?.focus(); }}>Keep working</Button><Button onClick={() => { setSubmitDialogOpen(false); submitButtonRef.current?.focus(); void submitExam(currentExam); }}>Submit test</Button></div></div></div>}
        {zoomedImage && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Zoomed exam image">
          <button type="button" onClick={() => setZoomedImage(null)} aria-label="Close zoomed image" className="absolute inset-0 cursor-zoom-out" />
          <button type="button" onClick={() => setZoomedImage(null)} className="ui-btn ui-btn--secondary absolute right-4 top-4 z-10">Close image</button>
          <img src={zoomedImage} alt="Zoomed exam content" className="relative z-[1] max-h-[90vh] max-w-full object-contain" />
        </div>}
      </div>
    );
  }

  const listedExams = exams.filter((exam) => {
    const status = getStatus(exam);
    return listFilter === 'all' || (listFilter === 'upcoming' ? ['ready', 'upcoming', 'in-progress'].includes(status) : status === 'completed');
  });
  const upcomingCount = exams.filter((exam) => ['ready', 'upcoming', 'in-progress'].includes(getStatus(exam))).length;
  const completedCount = exams.filter((exam) => getStatus(exam) === 'completed').length;

  if (initialExamId && !loading && !loadError && !exams.some((exam) => exam.id === initialExamId) && view === 'list') {
    return <div className="mx-auto max-w-2xl py-12 text-center"><h1 className="font-display text-2xl font-semibold text-orbit-ink">Test unavailable</h1><p className="mt-2 text-sm text-orbit-muted">This test is no longer available or your account does not have access to it.</p><Button className="mt-5" variant="secondary" onClick={() => router.replace('/student/exams')}>Back to tests</Button></div>;
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Tests</h1>
        <p className="mt-1 text-sm text-orbit-muted">Tests from batches you joined</p>
      </header>
      {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-clay-bg px-4 py-3 text-sm text-orbit-clay-ink"><span>{loadError}</span><Button variant="secondary" size="sm" onClick={() => void fetchExams()} loading={loading}>Retry</Button></div>}
      {releaseViewsChecked && !releaseViewsAvailable && !loadError && <p role="status" className="rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink">Tests are available, but scores and answer reviews remain hidden until the release-gated results service is available.</p>}
      <SegmentedControl
        label="Filter tests"
        value={listFilter}
        onChange={setListFilter}
        options={[
          { value: 'all', label: `All ${exams.length}` },
          { value: 'upcoming', label: `Upcoming ${upcomingCount}` },
          { value: 'completed', label: `Completed ${completedCount}` },
        ]}
      />
      {loading ? <div className="grid min-h-48 place-items-center"><Spinner size="lg" /></div>
        : loadError ? null
          : exams.length === 0 ? <div className="ui-card px-6 py-14 text-center"><AlertCircle className="mx-auto h-10 w-10 text-orbit-muted" /><p className="mt-3 font-semibold text-orbit-ink">{hasActiveBatches ? 'No tests assigned yet' : 'No active batches'}</p><p className="mt-1 text-sm text-orbit-muted">{hasActiveBatches ? 'Tests assigned by your teachers will appear here.' : 'Join a batch with your teacher’s code to see assigned tests.'}</p></div>
          : listedExams.length === 0 ? <div className="ui-card px-6 py-14 text-center text-sm text-orbit-muted">No completed tests yet.</div>
            : <div className="ui-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="ui-table min-w-0" aria-label="Your tests">
                  <thead><tr><th scope="col">Test</th><th scope="col" className="hidden md:table-cell">Batch</th><th scope="col" className="hidden lg:table-cell">Date &amp; time</th><th scope="col" className="hidden md:table-cell">Duration</th><th scope="col">Status</th><th scope="col" className="hidden md:table-cell">Score</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>{listedExams.map((exam) => {
                    const status = getStatus(exam);
                    const badgeVariant = status === 'ready' ? 'sage' : status === 'in-progress' ? 'pine' : status === 'upcoming' ? 'saf' : status === 'expired' ? 'clay' : 'sage';
                    const opensAt = exam.scheduled_at
                      ? new Date(exam.scheduled_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
                      : 'Available now';
                    return <tr key={exam.id}>
                      <td><p className="font-semibold text-orbit-ink">{exam.title}</p><p className="mt-0.5 text-xs text-orbit-muted">{exam.subject || 'Subject not set'}{exam.is_instant ? ' · Instant' : ''}</p></td>
                      <td className="hidden md:table-cell">{exam.batch_name ?? '—'}</td><td className="hidden lg:table-cell">{opensAt}</td><td className="hidden md:table-cell">{exam.duration_minutes} min</td>
                      <td><Badge variant={badgeVariant}>{status === 'ready' ? 'Ready' : status === 'in-progress' ? 'In progress' : status === 'upcoming' ? 'Upcoming' : status === 'expired' ? 'Closed' : 'Completed'}</Badge></td>
                      <td className="hidden md:table-cell">{status === 'completed' ? exam.total_score === null ? <span className="text-orbit-muted">{releaseViewsAvailable ? 'Awaiting release' : 'Unavailable'}</span> : `${exam.total_score} / ${exam.total_marks}` : '—'}</td>
                      <td>{status === 'ready' || status === 'in-progress' ? <Button size="sm" onClick={() => router.push(`/student/exams/${exam.id}/take`)} disabled={starting} className="whitespace-nowrap">{status === 'in-progress' ? 'Resume test' : 'See instructions'}</Button> : status === 'upcoming' ? <Button variant="secondary" size="sm" onClick={() => router.push(`/student/exams/${exam.id}/take`)}>Details</Button> : status === 'completed' && exam.total_score !== null ? <Link className="ui-link whitespace-nowrap text-sm" href="/student/results">View result</Link> : status === 'completed' ? <Link className="ui-link whitespace-nowrap text-sm" href="/student/results">{releaseViewsAvailable ? 'Awaiting release' : 'Results unavailable'}</Link> : <span className="whitespace-nowrap text-xs text-orbit-muted">Window closed</span>}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
            </div>}
    </div>
  );
}
