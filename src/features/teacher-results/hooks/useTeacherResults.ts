'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { fetchSubmissions, fetchTeacherExams } from '../services/teacher-results.service';

export function useTeacherResults(initialExamId?: string) {
  const { user } = useAuth();
  const [exams, setExams] = useState<{ id: string; title: string; subject?: string | null }[]>([]);
  const [submissions, setSubmissions] = useState<Awaited<ReturnType<typeof fetchSubmissions>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [examFilter, setExamFilter] = useState(initialExamId ?? '');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(false);
    if (!user) {
      setSubmissions([]);
      setExams([]);
      if (!silent) setLoading(false);
      return;
    }
    try {
      const [subs, examList] = await Promise.all([
        fetchSubmissions(examFilter || null),
        fetchTeacherExams(),
      ]);
      setSubmissions(subs);
      setExams(examList);
    } catch {
      setError(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, examFilter]);

  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  // 15-second polling
  useEffect(() => {
    pollingRef.current = setInterval(() => void load(true), 15_000);
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [load]);

  const filtered = submissions.filter((s) => {
    if (!debouncedSearch) return true;
    const name = ((s.users as { full_name?: string } | null)?.full_name ?? '').toLowerCase();
    return name.includes(debouncedSearch.toLowerCase());
  });

  const gradedScores = filtered.flatMap((result) => {
    const total = (result.exams as { total_marks?: number } | null)?.total_marks;
    return result.score !== null && total ? [{ score: result.score, total }] : [];
  });
  const stats = {
    total: filtered.length,
    avgScore: gradedScores.length
      ? Math.round(gradedScores.reduce((sum, result) => sum + result.score, 0) / gradedScores.length)
      : null,
    passRate: gradedScores.length
      ? Math.round(
          (gradedScores.filter((result) => (result.score / result.total) * 100 >= 40).length / gradedScores.length) * 100,
        )
      : null,
  };

  return {
    exams, submissions: filtered, loading, error,
    examFilter, setExamFilter,
    search, setSearch,
    stats, refresh: load,
  };
}
