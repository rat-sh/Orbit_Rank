'use client';

import { createContext, useCallback, useContext, useMemo } from 'react';
import { supabase } from '@/shared/services/supabase-client';
import type { UserProfile } from '@/shared/types/database.types';
import { useAuth } from '@/contexts/AuthContext';

interface StudentContextType {
  student: UserProfile | null;
  loading: boolean;
  error: string | null;
  joinBatch: (joinCode: string) => Promise<BatchJoinResult | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

export interface BatchJoinResult {
  requestId: string | null;
  batchId: string | null;
  batchName: string | null;
  teacherName: string | null;
  status: 'pending' | 'already_enrolled' | 'invalid_code' | 'rate_limited' | 'removed';
}

const StudentContext = createContext<StudentContextType>({
  student: null,
  loading: true,
  error: null,
  joinBatch: async () => null,
  signOut: async () => {},
  refresh: async () => {},
});

export function StudentProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, loading, error, signOut, refresh } = useAuth();

  const joinBatch = useCallback(async (joinCode: string) => {
    if (!user || profile?.role !== 'student') return null;

    const { data, error } = await supabase.rpc('request_batch_join_by_code', {
      p_join_code: joinCode.trim(),
    });

    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row || typeof row.out_status !== 'string') return null;

    const allowedStatuses: BatchJoinResult['status'][] = [
      'pending', 'already_enrolled', 'invalid_code', 'rate_limited', 'removed',
    ];
    if (!allowedStatuses.includes(row.out_status as BatchJoinResult['status'])) return null;

    return {
      requestId: typeof row.out_request_id === 'string' ? row.out_request_id : null,
      batchId: typeof row.out_batch_id === 'string' ? row.out_batch_id : null,
      batchName: typeof row.out_batch_name === 'string' ? row.out_batch_name : null,
      teacherName: typeof row.out_teacher_name === 'string' ? row.out_teacher_name : null,
      status: row.out_status as BatchJoinResult['status'],
    };
  }, [profile?.role, user]);

  const value = useMemo(() => ({
    student: profile?.role === 'student' ? profile : null,
    loading,
    error,
    joinBatch,
    signOut,
    refresh,
  }), [error, joinBatch, loading, profile, refresh, signOut]);

  return <StudentContext.Provider value={value}>{children}</StudentContext.Provider>;
}

export const useStudent = () => useContext(StudentContext);
