import { supabase } from '@/shared/services/supabase-client';

export interface LiveExamChoice {
  id: string;
  title: string;
  subject: string | null;
  status: 'scheduled' | 'active' | 'completed' | 'draft' | 'archived';
  duration_minutes: number;
  exam_key: string | null;
  scheduled_at: string | null;
  ends_at: string | null;
}

export interface LiveExamStudent {
  student_id: string;
  student_name: string;
  submission_id: string | null;
  student_status: 'submitted' | 'not_joined' | 'answering' | 'connection_lost';
  started_at: string | null;
  submitted_at: string | null;
  server_end_time: string | null;
  last_seen_at: string | null;
  answered_count: number;
  question_count: number;
  tab_switch_count: number;
}

export async function fetchLiveExams(): Promise<LiveExamChoice[]> {
  const { data, error } = await supabase
    .from('exams')
    .select('id, title, subject, status, duration_minutes, exam_key, scheduled_at, ends_at')
    .eq('is_published', true)
    .in('status', ['scheduled', 'active'])
    .order('scheduled_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as LiveExamChoice[];
}

export async function fetchLiveRoster(examId: string): Promise<LiveExamStudent[]> {
  const { data, error } = await supabase.rpc('get_teacher_live_exam', { p_exam_id: examId });
  if (error) throw error;
  return (data ?? []) as LiveExamStudent[];
}

export async function extendLiveExam(examId: string, minutes: number) {
  const { data, error } = await supabase.rpc('extend_live_exam_time', {
    p_exam_id: examId,
    p_minutes: minutes,
  });
  if (error) throw error;
  return data ?? 0;
}

export async function endLiveExam(examId: string) {
  const { data, error } = await supabase.rpc('end_live_exam', { p_exam_id: examId });
  if (error) throw error;
  return data ?? 0;
}
