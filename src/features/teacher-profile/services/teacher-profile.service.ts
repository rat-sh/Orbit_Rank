import { supabase } from '@/shared/services/supabase-client';

export interface TeacherProfileDetails {
  institution_name: string | null;
  subject: string | null;
}

export interface TeacherNotificationPreferences {
  teacher_id: string;
  join_requests: boolean;
  fee_claims: boolean;
  live_exam_start: boolean;
  student_phone_changes: boolean;
  updated_at?: string;
}

export const DEFAULT_TEACHER_NOTIFICATION_PREFERENCES = {
  join_requests: true,
  fee_claims: true,
  live_exam_start: true,
  student_phone_changes: false,
} as const;

export async function fetchTeacherProfileDetails(teacherId: string): Promise<TeacherProfileDetails> {
  const { data, error } = await supabase
    .from('teachers')
    .select('institution_name, subject')
    .eq('id', teacherId)
    .maybeSingle();

  if (error) throw error;
  return data ?? { institution_name: null, subject: null };
}

export async function saveTeacherProfileDetails(input: {
  fullName: string;
  phone: string;
  institutionName: string;
  subject: string;
}): Promise<void> {
  const { error } = await supabase.rpc('save_my_teacher_profile', {
    p_full_name: input.fullName,
    p_phone: input.phone || null,
    p_institution_name: input.institutionName || null,
    p_subject: input.subject || null,
  });

  if (error) throw error;
}

export async function fetchTeacherNotificationPreferences(
  teacherId: string,
): Promise<TeacherNotificationPreferences> {
  const { data, error } = await supabase
    .from('teacher_notification_preferences')
    .select('teacher_id, join_requests, fee_claims, live_exam_start, student_phone_changes, updated_at')
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (error) throw error;
  return data ?? { teacher_id: teacherId, ...DEFAULT_TEACHER_NOTIFICATION_PREFERENCES };
}

export async function saveTeacherNotificationPreferences(
  preferences: TeacherNotificationPreferences,
): Promise<TeacherNotificationPreferences> {
  const { data, error } = await supabase
    .from('teacher_notification_preferences')
    .upsert(preferences, { onConflict: 'teacher_id' })
    .select('teacher_id, join_requests, fee_claims, live_exam_start, student_phone_changes, updated_at')
    .single();

  if (error || !data) throw error ?? new Error('Could not save notification preferences.');
  return data;
}
