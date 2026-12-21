import { supabase } from '@/shared/services/supabase-client';
import { toLocalDateString } from '@/shared/utils/date.utils';
import { CalendarEvent, Schedule, ScheduleFormData } from '../types/calendar.types';

export async function fetchSchedules(userId: string): Promise<Schedule[]> {
  const { data, error } = await supabase
    .from('calendar_schedules')
    .select('id,teacher_id,batch_id,subject,schedule_date,start_time,duration,created_at')
    .eq('teacher_id', userId)
    .order('schedule_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) throw error;
  const rows = (data ?? []) as Array<Omit<Schedule, 'batch_name'>>;
  const batchIds = [...new Set(rows.map((row) => row.batch_id))];
  if (!batchIds.length) return [];
  const { data: batches, error: batchesError } = await supabase.from('batches').select('id,name').in('id', batchIds);
  if (batchesError) throw batchesError;
  const names = new Map((batches ?? []).map((batch) => [batch.id, batch.name]));
  return rows.map((row) => ({ ...row, batch_name: names.get(row.batch_id) ?? 'Batch' }));
}

export async function fetchTeacherCalendarEvents(userId: string): Promise<CalendarEvent[]> {
  const [schedules, { data: exams, error: examsError }] = await Promise.all([
    fetchSchedules(userId),
    supabase.from('exams')
      .select('id,batch_id,batch_ids,title,subject,scheduled_at,duration_minutes,is_published,status')
      .eq('teacher_id', userId)
      .not('scheduled_at', 'is', null)
      .neq('status', 'archived')
      .order('scheduled_at', { ascending: true }),
  ]);
  if (examsError) throw examsError;

  const classEvents: CalendarEvent[] = schedules.map((schedule) => ({
    id: `schedule:${schedule.id}`,
    source_id: schedule.id,
    source: 'schedule',
    batch_id: schedule.batch_id,
    batch_ids: [schedule.batch_id],
    batch_name: schedule.batch_name,
    subject: schedule.subject,
    schedule_date: schedule.schedule_date,
    start_time: schedule.start_time,
    duration: schedule.duration,
    type: 'class',
  }));
  const examRows = (exams ?? []) as Array<{
    id: string;
    batch_id: string | null;
    batch_ids: string[] | null;
    title: string;
    subject: string | null;
    scheduled_at: string | null;
    duration_minutes: number;
    is_published: boolean;
    status: string;
  }>;
  const assignedBatchIds = [...new Set(examRows.flatMap((exam) => [exam.batch_id, ...(exam.batch_ids ?? [])].filter((id): id is string => Boolean(id))))];
  const batchNames = new Map<string, string>();
  if (assignedBatchIds.length) {
    const { data: batches, error: batchesError } = await supabase.from('batches').select('id,name').in('id', assignedBatchIds);
    if (batchesError) throw batchesError;
    for (const batch of batches ?? []) batchNames.set(batch.id, batch.name);
  }
  const examEvents: CalendarEvent[] = examRows.flatMap((exam): CalendarEvent[] => {
    if (!exam.scheduled_at) return [];
    const startsAt = new Date(exam.scheduled_at);
    if (!Number.isFinite(startsAt.getTime())) return [];
    const batchIds = [...new Set([exam.batch_id, ...(exam.batch_ids ?? [])].filter((id): id is string => Boolean(id)))];
    const batchName = batchIds.map((id) => batchNames.get(id)).filter((name): name is string => Boolean(name)).join(', ')
      || (batchIds.length > 1 ? 'Multiple batches' : 'No batch assigned');
    return [{
      id: `exam:${exam.id}`,
      source_id: exam.id,
      source: 'exam',
      batch_id: exam.batch_id,
      batch_ids: batchIds,
      batch_name: batchName,
      subject: exam.title,
      schedule_date: toLocalDateString(startsAt),
      start_time: `${String(startsAt.getHours()).padStart(2, '0')}:${String(startsAt.getMinutes()).padStart(2, '0')}`,
      duration: `${exam.duration_minutes} min`,
      type: 'exam',
      is_published: exam.is_published,
      status: exam.status,
    }];
  });
  return [...classEvents, ...examEvents].sort((a, b) =>
    a.schedule_date.localeCompare(b.schedule_date) || a.start_time.localeCompare(b.start_time),
  );
}

export async function addSchedule(form: ScheduleFormData & { teacher_id?: string }): Promise<Schedule> {
  const { data, error } = await supabase.from('calendar_schedules').insert({
    teacher_id: form.teacher_id,
    batch_id: form.batch_id,
    subject: form.subject,
    schedule_date: form.schedule_date,
    start_time: form.start_time,
    duration: form.duration || '1 hour',
  }).select().single();

  if (error || !data) throw error ?? new Error('Failed to create schedule');
  return { ...(data as Omit<Schedule, 'batch_name'>), batch_name: form.batch_name };
}

export async function createScheduleService(userId: string, form: ScheduleFormData): Promise<void> {
  await addSchedule({ ...form, teacher_id: userId });
}

export async function updateSchedule(editingId: string, form: Partial<ScheduleFormData>): Promise<void> {
  const { batch_id, subject, schedule_date, start_time, duration } = form;
  const { error } = await supabase
    .from('calendar_schedules')
    .update({ batch_id, subject, schedule_date, start_time, duration })
    .eq('id', editingId);

  if (error) throw error;
}

export async function updateScheduleService(editingId: string, form: ScheduleFormData): Promise<void> {
  await updateSchedule(editingId, form);
}

export async function deleteSchedule(id: string): Promise<void> {
  const { error } = await supabase
    .from('calendar_schedules')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

export async function deleteScheduleService(id: string): Promise<void> {
  await deleteSchedule(id);
}
