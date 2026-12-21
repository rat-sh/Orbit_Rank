export interface Schedule {
  id: string;
  teacher_id: string;
  batch_id: string;
  batch_name: string;
  subject: string;
  schedule_date: string;
  start_time: string;
  duration: string;
  created_at: string;
}

export type CalendarSchedule = Schedule;

export interface CalendarEvent {
  id: string;
  source_id: string;
  source: 'schedule' | 'exam';
  batch_id: string | null;
  batch_ids: string[];
  batch_name: string;
  subject: string;
  schedule_date: string;
  start_time: string;
  duration: string;
  type: 'class' | 'exam';
  is_published?: boolean;
  status?: string;
}

export type ModalMode = 'add' | 'edit';

export interface ScheduleFormData {
  batch_id: string;
  batch_name: string;
  subject: string;
  schedule_date: string;
  start_time: string;
  duration: string;
}
