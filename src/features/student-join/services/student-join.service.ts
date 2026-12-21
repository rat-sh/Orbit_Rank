import { supabase } from '@/shared/services/supabase-client';

export interface StudentBatchJoinRequest {
  request_id: string;
  batch_id: string;
  batch_name: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  requested_at: string;
}

export async function fetchMyBatchJoinRequests(): Promise<StudentBatchJoinRequest[]> {
  const { data, error } = await supabase.rpc('get_my_batch_join_requests');
  if (error) throw error;
  return (data as StudentBatchJoinRequest[] | null) ?? [];
}
