import { supabase } from '@/shared/services/supabase-client';

export async function fetchUpcomingExams(teacherId: string) {
  const { data, error } = await supabase
    .from('exams')
    .select('*, batches(*)')
    .eq('teacher_id', teacherId)
    .in('status', ['scheduled', 'active'])
    .order('scheduled_at');
  if (error) throw error;
  return data ?? [];
}
