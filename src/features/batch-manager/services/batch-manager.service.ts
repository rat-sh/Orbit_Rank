import { supabase } from '@/shared/services/supabase-client';
import { Batch, BatchJoinRequest, BatchStudent, BatchFormData, StudentDeviceApproval, TeacherStudentNote } from '../types/batch.types';
import { generateJoinCode, getDatesForDays } from '../utils/batch.utils';

export async function fetchBatches(userId: string): Promise<Batch[]> {
  const { data, error } = await supabase
    .from('batches')
    .select('*')
    .eq('teacher_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as Batch[]) ?? [];
}

export async function fetchStudents(batchId: string): Promise<BatchStudent[]> {
  const { data: enrollments, error } = await supabase
    .from('batch_enrollments')
    .select('student_id, enrolled_at, users(full_name, phone)')
    .eq('batch_id', batchId)
    .eq('is_active', true);

  if (error) throw error;
  const studentIds = (enrollments ?? []).map((row) => row.student_id);
  const { data: profileRows, error: profileError } = studentIds.length
    ? await supabase.from('student_profile_details').select('student_id, roll_number').in('student_id', studentIds)
    : { data: [], error: null };
  const rollNumbers = new Map((profileError ? [] : (profileRows ?? [])).map((row) => [row.student_id, row.roll_number]));
  const students: BatchStudent[] = [];
  (enrollments ?? []).forEach((enrollment) => {
    const member = Array.isArray(enrollment.users) ? enrollment.users[0] : enrollment.users;
    students.push({
      student_id: enrollment.student_id,
      name: member?.full_name ?? 'Student',
      phone: member?.phone ?? null,
      roll_number: rollNumbers.get(enrollment.student_id) ?? null,
      joined_at: enrollment.enrolled_at,
      batch_id: batchId,
    });
  });
  return students;
}

export async function fetchStudentDeviceApprovals(batchId: string): Promise<StudentDeviceApproval[]> {
  const { data, error } = await supabase.rpc('get_teacher_device_approvals', { p_batch_id: batchId });
  if (error) throw error;
  return (data as StudentDeviceApproval[] | null) ?? [];
}

export async function decideStudentDeviceRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
): Promise<string> {
  const { data, error } = await supabase.rpc('decide_student_device_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_reason: null,
  });
  if (error) throw error;
  return String(data);
}

export async function fetchBatchJoinRequests(batchId: string): Promise<BatchJoinRequest[]> {
  const { data, error } = await supabase.rpc('get_batch_join_requests', {
    p_batch_id: batchId,
  });
  if (error) throw error;
  return (data as BatchJoinRequest[] | null) ?? [];
}

export async function decideBatchJoinRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
): Promise<'approved' | 'rejected' | 'already_decided'> {
  const { data, error } = await supabase.rpc('decide_batch_join_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_note: null,
  });
  if (error) throw error;
  if (data === decision) return decision;
  if (data === 'pending' || data === 'cancelled') return 'already_decided';
  throw new Error('The request decision could not be confirmed. Refresh and try again.');
}

export async function fetchTeacherStudentNotes(batchId: string): Promise<TeacherStudentNote[]> {
  const { data, error } = await supabase
    .from('teacher_student_notes')
    .select('student_id, batch_id, note, updated_at')
    .eq('batch_id', batchId)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data as TeacherStudentNote[] | null) ?? [];
}

export async function saveTeacherStudentNote(
  teacherId: string,
  batchId: string,
  studentId: string,
  note: string,
): Promise<TeacherStudentNote> {
  const normalizedNote = note.trim();
  if (normalizedNote.length > 4000) throw new Error('Notes must be 4,000 characters or fewer.');

  if (!normalizedNote) {
    const { error } = await supabase
      .from('teacher_student_notes')
      .delete()
      .eq('teacher_id', teacherId)
      .eq('batch_id', batchId)
      .eq('student_id', studentId);
    if (error) throw error;
    return { batch_id: batchId, student_id: studentId, note: '', updated_at: new Date().toISOString() };
  }

  const { data, error } = await supabase
    .from('teacher_student_notes')
    .upsert({
      teacher_id: teacherId,
      batch_id: batchId,
      student_id: studentId,
      note: normalizedNote,
    }, { onConflict: 'teacher_id,batch_id,student_id' })
    .select('student_id, batch_id, note, updated_at')
    .single();

  if (error || !data) throw error ?? new Error('Could not save the private note.');
  return data as TeacherStudentNote;
}

export async function fetchBatchesAndStudents(userId: string): Promise<{ batches: Batch[]; students: BatchStudent[] }> {
  const batchData = await fetchBatches(userId);
  const allStudents: BatchStudent[] = [];

  for (const b of batchData) {
    const students = await fetchStudents(b.id);
    allStudents.push(...students);
  }

  const batches = batchData.map((batch) => ({
    ...batch,
    studentCount: allStudents.filter((student) => student.batch_id === batch.id).length,
  }));

  return { batches, students: allStudents };
}

export async function createBatch(params: { teacherId: string; name: string; subject?: string; joinCode?: string }): Promise<Batch> {
  const joinCode = params.joinCode || generateJoinCode(params.name);
  const { data, error } = await supabase
    .from('batches')
    .insert({
      teacher_id: params.teacherId,
      name: params.name.trim(),
      subject: params.subject?.trim() || null,
      join_code: joinCode,
      is_active: true,
    })
    .select()
    .single();

  if (error || !data) throw error ?? new Error('Failed to create batch');
  return data as Batch;
}

export async function createBatchService(userId: string, form: BatchFormData): Promise<{ newBatch: Batch; calendarCount: number }> {
  const newBatch = await createBatch({ teacherId: userId, name: form.name, subject: form.subject });

  let calendarCount = 0;
  if (form.classTime && form.startDate && form.endDate && form.selectedDays.length > 0) {
    const dates = getDatesForDays(form.startDate, form.endDate, form.selectedDays);
    if (dates.length > 0) {
      const calRows = dates.map((d: string) => ({
        teacher_id: userId,
        batch_id: newBatch.id,
        subject: form.subject.trim() || form.name.trim(),
        schedule_date: d,
        start_time: form.classTime,
        duration: form.duration || '1 hour',
      }));

      const { error: calErr } = await supabase.from('calendar_schedules').insert(calRows);
      if (calErr) throw calErr;
      calendarCount = dates.length;
    }
  }

  return { newBatch: { ...newBatch, studentCount: 0 }, calendarCount };
}

export async function removeStudentFromBatch(studentId: string, batchId?: string): Promise<void> {
  let query = supabase.from('batch_enrollments').update({ is_active: false }).eq('student_id', studentId);
  if (batchId) {
    query = query.eq('batch_id', batchId);
  }
  const { error } = await query;
  if (error) throw error;
}

export async function removeStudentFromBatchService(studentId: string, batchId: string): Promise<void> {
  await removeStudentFromBatch(studentId, batchId);
}

export async function deleteBatch(batchId: string): Promise<void> {
  const { error } = await supabase.from('batches').delete().eq('id', batchId);
  if (error) throw error;
}

export async function deleteBatchService(batchId: string): Promise<void> {
  const { error } = await supabase.from('batches').delete().eq('id', batchId);
  if (error) throw error;
}
