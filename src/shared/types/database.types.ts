// ─── Database Types ──────────────────────────────────────────────────────────
// Migrated from x-pert_web/src/lib/supabase.ts
// Single source of truth for all DB entity shapes.

export type UserRole = 'teacher' | 'student' | 'parent';

export interface UserProfile {
  id: string;
  full_name: string;
  role: UserRole;
  email: string | null;
  phone: string | null;
  preferred_language?: 'en' | 'hi';
  date_of_birth?: string | null;
  pin_set_at?: string | null;
  created_at: string;
}

export interface Teacher {
  id: string;
  institution_name: string | null;
  subject?: string | null;
  upi_id?: string | null;
  upi_qr_url?: string | null;
  plan: 'free' | 'pro';
  plan_expires_at?: string | null;
  created_at?: string;
}

export interface Batch {
  id: string;
  teacher_id: string;
  name: string;
  subject: string | null;
  board?: 'cbse' | 'icse' | 'jee' | 'neet' | 'state' | 'aptitude' | null;
  join_code: string;
  is_active: boolean;
  academic_year?: string | null;
  created_at: string;
}

export interface BatchEnrollment {
  id: string;
  batch_id: string;
  student_id: string;
  enrolled_at: string;
  is_active: boolean;
}

export type ExamStatus = 'draft' | 'scheduled' | 'active' | 'completed' | 'archived';
export type ExamType = 'test' | 'pyq_practice' | 'mock';
export type BoardTag = 'cbse' | 'icse' | 'jee' | 'neet' | 'state' | 'aptitude';

export interface Exam {
  id: string;
  batch_id: string | null;
  teacher_id: string;
  title: string;
  subject: string | null;
  exam_type?: ExamType;
  board_tag?: BoardTag | null;
  duration_minutes: number;
  total_marks: number;
  negative_marking: boolean;
  negative_marks_per_wrong: number;
  exam_key?: string | null;
  exam_pin?: string | null;
  share_link?: string | null;
  batch_ids?: string[];
  is_published: boolean;
  status?: ExamStatus;
  allow_pyq?: boolean;
  no_reverse_back?: boolean;
  per_question_time_seconds?: number | null;
  is_instant?: boolean;
  manual_grading_required?: boolean;
  instant_expires_at?: string | null;
  /** null = open exam (no time restriction) */
  scheduled_at: string | null;
  ends_at?: string | null;
  created_at: string;
  // joined
  batches?: Batch;
}

export type QuestionType = 'mcq' | 'msq' | 'true_false' | 'numerical' | 'numerical_range' | 'theoretical' | 'game';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface ExamSection {
  id: string;
  exam_id: string;
  title: string;
  instructions: string | null;
  order_index: number;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Question {
  id: string;
  exam_id: string | null;
  section_id?: string | null;
  pyq_bank_id?: string | null;
  question_text: string;
  question_type: QuestionType;
  options: string[] | null;
  correct_answer: string | null;
  metadata?: Record<string, unknown>;
  scoring_config?: Record<string, unknown>;
  marks: number;
  positive_marks?: number;
  negative_marks?: number;
  option_images?: (string | null)[] | null;
  question_image?: string | null;
  chapter_tag?: string | null;
  difficulty?: Difficulty | null;
  order_index: number;
  is_pyq: boolean;
  section_title?: string | null;
  created_at?: string;
}

export interface ExamSubmission {
  id: string;
  exam_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  server_end_time?: string | null;
  total_score: number | null;
  percentage?: number | null;
  grading_status?: 'pending' | 'completed';
  results_released_at?: string | null;
  rank_in_batch?: number | null;
  tab_switch_count: number;
  is_late: boolean;
  exams?: Exam;
  users?: UserProfile;
  batches?: Batch;
  submission_answers?: SubmissionAnswer[];
}

export interface SubmissionAnswer {
  id: string;
  submission_id: string;
  question_id: string;
  student_answer: string | null;
  is_correct: boolean | null;
  marks_awarded: number | null;
  manual_marks_awarded?: number | null;
  manual_feedback?: string | null;
  manual_graded_at?: string | null;
  questions?: Question;
}

export interface CalendarSchedule {
  id: string;
  teacher_id: string;
  batch_id: string;
  subject: string;
  schedule_date: string;
  start_time: string;
  duration: string;
  created_at: string;
}

export interface AttemptEvent {
  id: string;
  submission_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export interface StudentExamViewRow {
  id: string;
  batch_id: string | null;
  batch_ids: string[] | null;
  teacher_id: string;
  title: string;
  subject: string | null;
  exam_type: ExamType;
  board_tag: BoardTag | null;
  duration_minutes: number;
  total_marks: number;
  negative_marking: boolean;
  negative_marks_per_wrong: number;
  is_published: boolean;
  status: ExamStatus;
  allow_pyq: boolean;
  no_reverse_back: boolean;
  per_question_time_seconds: number | null;
  is_instant: boolean;
  manual_grading_required?: boolean;
  instant_expires_at: string | null;
  scheduled_at: string | null;
  created_at: string;
}

export interface StudentQuestionViewRow {
  id: string;
  exam_id: string | null;
  question_text: string;
  question_type: QuestionType;
  options: unknown;
  marks: number;
  positive_marks: number;
  negative_marks: number;
  option_images: unknown;
  question_image: string | null;
  chapter_tag: string | null;
  difficulty: Difficulty;
  order_index: number;
  is_pyq: boolean;
  section_title: string | null;
}

export interface StudentResultViewRow {
  submission_id: string;
  exam_id: string;
  exam_title: string;
  total_score: number | null;
  total_marks: number;
  started_at: string;
  submitted_at: string;
  percentage: number | null;
  batch_name?: string | null;
}

export interface StudentAnswerReviewViewRow {
  submission_id: string;
  question_id: string;
  question_text: string;
  question_type: QuestionType;
  correct_answer: string | null;
  student_answer: string | null;
  is_correct: boolean | null;
  marks_awarded: number | null;
  max_marks: number;
  teacher_feedback?: string | null;
}

export interface DatabaseFunctions {
  current_user_role: {
    Args: Record<string, never>;
    Returns: UserRole | null;
  };
  start_exam: {
    Args: { p_exam_id: string };
    Returns: Array<{ submission_id: string; server_end_time: string }>;
  };
  submit_exam: {
    Args: { p_submission_id: string; p_answers: unknown };
    Returns: Array<{ total_score: number; percentage: number }>;
  };
  request_batch_join_by_code: {
    Args: { p_join_code: string };
    Returns: Array<{
      out_request_id: string | null;
      out_batch_id: string | null;
      out_batch_name: string | null;
      out_teacher_name: string | null;
      out_status: 'pending' | 'already_enrolled' | 'invalid_code' | 'rate_limited' | 'removed';
    }>;
  };
  get_my_batch_join_requests: {
    Args: Record<string, never>;
    Returns: Array<{ request_id: string; batch_id: string; batch_name: string; status: string; requested_at: string }>;
  };
  get_batch_join_requests: {
    Args: { p_batch_id: string };
    Returns: Array<{ request_id: string; student_id: string; student_name: string; requested_at: string }>;
  };
  decide_batch_join_request: {
    Args: { p_request_id: string; p_decision: 'approved' | 'rejected'; p_note?: string | null };
    Returns: string;
  };
  save_exam_answers: {
    Args: { p_submission_id: string; p_answers: unknown };
    Returns: undefined;
  };
  record_tab_switch: {
    Args: { p_submission_id: string };
    Returns: number;
  };
  get_my_user_profile: {
    Args: Record<string, never>;
    Returns: UserProfile[];
  };
  save_exam_paper: {
    Args: { p_exam: Record<string, unknown>; p_questions: unknown; p_manual_grading_required: boolean };
    Returns: string;
  };
  duplicate_exam: {
    Args: { p_exam_id: string };
    Returns: string;
  };
  get_teacher_exam_results: {
    Args: { p_exam_id?: string | null };
    Returns: Array<{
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
    }>;
  };
  get_teacher_result_answers: {
    Args: { p_submission_id: string };
    Returns: Array<{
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
    }>;
  };
  get_teacher_exam_question_analytics: {
    Args: { p_exam_id: string };
    Returns: Array<{
      question_id: string;
      question_order: number;
      question_text: string;
      question_type: string;
      max_marks: number;
      response_count: number;
      accuracy_pct: number | null;
      pending_manual_count: number;
    }>;
  };
  get_teacher_manual_grading_queue: {
    Args: { p_exam_id?: string | null; p_include_graded?: boolean };
    Returns: Array<{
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
    }>;
  };
  save_manual_grade: {
    Args: { p_submission_id: string; p_question_id: string; p_marks: number; p_feedback?: string | null };
    Returns: Array<{
      total_score: number;
      percentage: number;
      grading_status: 'pending' | 'completed';
      graded_count: number;
      total_manual_count: number;
    }>;
  };
  release_exam_results: {
    Args: { p_exam_id: string };
    Returns: number;
  };
  record_exam_heartbeat: {
    Args: { p_submission_id: string; p_has_saved_answer?: boolean };
    Returns: string;
  };
  get_teacher_live_exam: {
    Args: { p_exam_id: string };
    Returns: Array<{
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
    }>;
  };
  extend_live_exam_time: {
    Args: { p_exam_id: string; p_minutes: number };
    Returns: number;
  };
  end_live_exam: {
    Args: { p_exam_id: string };
    Returns: number;
  };
  request_student_device_approval: {
    Args: { p_batch_id: string; p_opaque_install_key: string; p_display_label: string };
    Returns: Array<{ request_id: string; request_status: 'pending' | 'approved' }>;
  };
  get_teacher_device_approvals: {
    Args: { p_batch_id: string };
    Returns: Array<{
      request_id: string;
      student_id: string;
      student_name: string;
      student_email: string | null;
      device_label: string;
      request_status: 'pending' | 'approved' | 'rejected' | 'revoked';
      requested_at: string;
      reviewed_at: string | null;
      rejection_reason: string | null;
    }>;
  };
  decide_student_device_request: {
    Args: { p_request_id: string; p_decision: 'approved' | 'rejected'; p_reason?: string | null };
    Returns: string;
  };
  get_teacher_student_record: {
    Args: { p_student_id: string };
    Returns: {
      student: { id: string; full_name: string; email: string | null; phone: string | null; created_at: string; roll_number: string | null };
      batches: Array<{ id: string; name: string; subject: string | null; is_active: boolean; enrolled_at: string }>;
      results: Array<{ exam_id: string; exam_title: string; submitted_at: string; total_score: number | null; total_marks: number; grading_status: 'pending' | 'completed'; results_released_at: string | null }>;
      notes: Array<{ batch_id: string; batch_name: string; note: string; updated_at: string }>;
      devices: Array<{ batch_id: string; batch_name: string; device_label: string; status: string; requested_at: string; reviewed_at: string | null }>;
    };
  };
  create_student_import_job: {
    Args: { p_batch_id: string; p_rows: unknown };
    Returns: string;
  };
  get_student_import_rows: {
    Args: { p_job_id: string };
    Returns: Array<{
      job_id: string;
      batch_id: string;
      row_id: string;
      row_number: number;
      full_name: string;
      email: string;
      roll_number: string | null;
      row_state: 'ready' | 'invalid' | 'duplicate' | 'invited' | 'accepted' | 'failed';
      issues: string[];
      clerk_invitation_id: string | null;
      error_message: string | null;
    }>;
  };
  record_student_import_invitation: {
    Args: { p_job_id: string; p_row_id: string; p_invitation_id: string | null; p_error?: string | null };
    Returns: string;
  };
  complete_student_import_signup: {
    Args: { p_row_id: string; p_student_id: string };
    Returns: boolean;
  };
  get_teacher_fee_desk: {
    Args: { p_batch_id?: string | null };
    Returns: unknown;
  };
  save_teacher_fee_plan: {
    Args: { p_plan_id: string | null; p_batch_id: string; p_name: string; p_amount_minor: number; p_currency: string; p_cadence: string; p_due_day: number | null; p_active: boolean };
    Returns: string;
  };
  generate_teacher_fee_invoices: {
    Args: { p_plan_id: string; p_period_start: string; p_period_end: string; p_due_date: string };
    Returns: number;
  };
  record_teacher_fee_entry: {
    Args: { p_invoice_id: string; p_entry_type: 'payment' | 'refund' | 'waiver'; p_amount_minor: number; p_note?: string | null };
    Returns: string;
  };
  decide_teacher_fee_claim: {
    Args: { p_claim_id: string; p_decision: 'confirmed' | 'rejected'; p_note?: string | null };
    Returns: string;
  };
  save_teacher_payment_method: {
    Args: { p_method_id: string | null; p_batch_id: string; p_label: string; p_method_type: string; p_instructions: string; p_enabled: boolean };
    Returns: string;
  };
  save_teacher_fee_access_rule: {
    Args: { p_batch_id: string; p_block_exam_entry: boolean; p_grace_days: number };
    Returns: undefined;
  };
  post_teacher_fee_message: {
    Args: { p_batch_id: string; p_body: string };
    Returns: string;
  };
  get_student_fee_desk: {
    Args: Record<string, never>;
    Returns: unknown;
  };
  submit_fee_claim: {
    Args: { p_invoice_id: string; p_amount_minor: number; p_method_label: string; p_reference_text?: string | null };
    Returns: string;
  };
  create_paper_import_job: {
    Args: { p_source_file_name: string; p_questions: unknown };
    Returns: string;
  };
  get_teacher_paper_import_jobs: {
    Args: Record<string, never>;
    Returns: Array<{ job_id: string; source_file_name: string; job_status: string; item_count: number; approved_count: number; created_at: string; committed_exam_id: string | null }>;
  };
  get_teacher_paper_import_job: {
    Args: { p_job_id: string };
    Returns: unknown;
  };
  update_teacher_paper_import_item: {
    Args: { p_job_id: string; p_item_id: string; p_review_state: 'approved' | 'rejected' | 'needs_review'; p_question: unknown };
    Returns: string;
  };
  commit_teacher_paper_import: {
    Args: { p_job_id: string; p_batch_id: string; p_title: string; p_subject: string | null; p_duration_minutes: number; p_manual_grading_required: boolean };
    Returns: string;
  };
}
