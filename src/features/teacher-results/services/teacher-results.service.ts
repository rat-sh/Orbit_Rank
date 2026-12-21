import { supabase } from '@/shared/services/supabase-client';

export interface TeacherResult {
  submission_id: string;
  exam_id: string;
  student_id: string;
  student_name: string;
  exam_title: string;
  batch_name: string;
  total_score: number | null;
  total_marks: number;
  percentage: number | null;
  started_at: string;
  submitted_at: string;
  tab_switch_count: number;
  grading_status: 'pending' | 'completed';
  results_released_at: string | null;
}

export interface TeacherResultAnswer {
  question_id: string;
  question_order: number;
  question_text: string;
  question_type: string;
  correct_answer: string | null;
  student_answer: string | null;
  is_correct: boolean | null;
  marks_awarded: number;
  max_marks: number;
  manual_feedback: string | null;
}

export interface TeacherQuestionAnalytics {
  question_id: string;
  question_order: number;
  question_text: string;
  question_type: string;
  max_marks: number;
  response_count: number;
  accuracy_pct: number | null;
  pending_manual_count: number;
}

export interface ManualGradingItem {
  submission_id: string;
  exam_id: string;
  student_id: string;
  student_name: string;
  exam_title: string;
  question_id: string;
  question_order: number;
  question_text: string;
  correct_answer: string | null;
  student_answer: string | null;
  max_marks: number;
  manual_marks_awarded: number | null;
  manual_feedback: string | null;
  manual_graded_at: string | null;
}

export async function fetchSubmissions(examId?: string | null) {
  const results = await fetchTeacherResults(examId);
  return results.map((result) => ({
    id: result.submission_id,
    exam_id: result.exam_id,
    student_id: result.student_id,
    score: result.total_score,
    total_score: result.total_score,
    percentage: result.percentage,
    started_at: result.started_at,
    submitted_at: result.submitted_at,
    tab_switch_count: result.tab_switch_count,
    grading_status: result.grading_status,
    results_released_at: result.results_released_at,
    users: { full_name: result.student_name },
    exams: { title: result.exam_title, total_marks: result.total_marks, batches: { name: result.batch_name } },
  }));
}

export async function fetchTeacherResults(examId?: string | null): Promise<TeacherResult[]> {
  const { data, error } = await supabase.rpc('get_teacher_exam_results', {
    p_exam_id: examId ?? null,
  });
  if (error) throw error;
  return (data ?? []) as TeacherResult[];
}

export async function fetchTeacherExams() {
  const { data, error } = await supabase
    .from('exams')
    .select('id, title, subject, total_marks, manual_grading_required, status')
    .neq('status', 'archived')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchResultAnswers(submissionId: string): Promise<TeacherResultAnswer[]> {
  const { data, error } = await supabase.rpc('get_teacher_result_answers', {
    p_submission_id: submissionId,
  });
  if (error) throw error;
  return (data ?? []) as TeacherResultAnswer[];
}

export async function fetchQuestionAnalytics(examId: string): Promise<TeacherQuestionAnalytics[]> {
  const { data, error } = await supabase.rpc('get_teacher_exam_question_analytics', {
    p_exam_id: examId,
  });
  if (error) throw error;
  return (data ?? []) as TeacherQuestionAnalytics[];
}

export async function fetchManualGradingQueue(
  examId?: string | null,
  includeGraded = false,
): Promise<ManualGradingItem[]> {
  const { data, error } = await supabase.rpc('get_teacher_manual_grading_queue', {
    p_exam_id: examId ?? null,
    p_include_graded: includeGraded,
  });
  if (error) throw error;
  return (data ?? []) as ManualGradingItem[];
}

export async function saveManualGrade(input: {
  submissionId: string;
  questionId: string;
  marks: number;
  feedback: string;
}) {
  const { data, error } = await supabase.rpc('save_manual_grade', {
    p_submission_id: input.submissionId,
    p_question_id: input.questionId,
    p_marks: input.marks,
    p_feedback: input.feedback || null,
  });
  if (error) throw error;
  return data?.[0] ?? null;
}

export async function releaseExamResults(examId: string) {
  const { data, error } = await supabase.rpc('release_exam_results', { p_exam_id: examId });
  if (error) throw error;
  return data ?? 0;
}
