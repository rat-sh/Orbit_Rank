export interface Batch {
  id: string;
  name: string;
  subject: string | null;
  join_code: string;
  is_active: boolean;
  created_at: string;
  studentCount?: number;
}

export interface BatchStudent {
  student_id: string;
  name: string;
  phone?: string | null;
  roll_number?: string | null;
  joined_at: string;
  batch_id: string;
}

export interface StudentDeviceApproval {
  request_id: string;
  student_id: string;
  student_name: string;
  student_email: string | null;
  device_label: string;
  request_status: 'pending' | 'approved' | 'rejected' | 'revoked';
  requested_at: string;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

export interface BatchJoinRequest {
  request_id: string;
  student_id: string;
  student_name: string;
  requested_at: string;
}

export interface TeacherStudentNote {
  student_id: string;
  batch_id: string;
  note: string;
  updated_at: string;
}

export interface BatchFormData {
  name: string;
  subject: string;
  selectedDays: number[];
  classTime: string;
  duration: string;
  startDate: string;
  endDate: string;
}
