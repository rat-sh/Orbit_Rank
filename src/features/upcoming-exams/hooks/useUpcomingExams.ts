'use client';
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchUpcomingExams } from '../services/upcoming-exams.service';

export function useUpcomingExams() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Awaited<ReturnType<typeof fetchUpcomingExams>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    if (!user) {
      setExams([]);
      setLoading(false);
      return;
    }
    try {
      setExams(await fetchUpcomingExams(user.id));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  return { exams, loading, error, refresh: load };
}
