'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, Plus, RefreshCw } from 'lucide-react';
import { supabase } from '@/shared/services/supabase-client';
import { useAuth } from '@/contexts/AuthContext';
import type { Exam, Batch } from '@/shared/types/database.types';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Spinner } from '@/shared/components/ui/Spinner';
import { Table } from '@/shared/components/ui/Table';

type UpcomingExam = Exam & { batches?: Batch | null; enrollmentCount: number | null };

const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const formatDay = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function UpcomingExamsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [exams, setExams] = useState<UpcomingExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!user) {
        setExams([]);
        setLoading(false);
        return;
      }
      const load = async () => {
        setLoading(true);
        setError(false);
        try {
          const { data, error: fetchError } = await supabase
            .from('exams')
            .select('*, batches(*)')
            .eq('teacher_id', user.id)
            .eq('is_published', true)
            .gte('scheduled_at', new Date().toISOString())
            .order('scheduled_at', { ascending: true });

          if (fetchError) throw fetchError;
          if (data && active) {
            const withCounts = await Promise.all(data.map(async (exam) => {
              const { count, error: countError } = await supabase
                .from('batch_enrollments')
                .select('*', { count: 'exact', head: true })
                .eq('batch_id', exam.batch_id)
                .eq('is_active', true);
              if (countError) throw countError;
              return { ...exam, enrollmentCount: count } as UpcomingExam;
            }));
            if (active) setExams(withCounts);
          }
        } catch {
          if (active) setError(true);
        } finally {
          if (active) setLoading(false);
        }
      };
      void load();
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [reloadKey, user]);

  const nextWeek = (now ?? Number.POSITIVE_INFINITY) + 7 * 24 * 60 * 60 * 1000;
  const weekExams = exams.filter((exam) => exam.scheduled_at && new Date(exam.scheduled_at).getTime() <= nextWeek);
  const liveCount = weekExams.filter((exam) => exam.status === 'active').length;
  const scheduledCount = weekExams.filter((exam) => exam.status !== 'active').length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Upcoming tests</h1>
          <p className="mt-1 text-sm text-orbit-muted">{error ? 'Upcoming test counts unavailable' : `Next 7 days · ${liveCount} live, ${scheduledCount} scheduled`}</p>
        </div>
        <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => router.push('/teacher/exams')}>Create test</Button>
      </header>

      {loading ? <div className="grid min-h-48 place-items-center"><Spinner size="lg" /></div> : error ? (
        <EmptyState icon={CalendarDays} title="Could not load upcoming tests" description="The published test or enrollment data could not be read." action={<Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)} icon={<RefreshCw className="h-4 w-4" />}>Try again</Button>} />
      ) : weekExams.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No upcoming tests" description="Published tests scheduled in the next 7 days will appear here." action={<Link className="ui-btn ui-btn--primary ui-btn--sm" href="/teacher/exams">Create a test</Link>} />
      ) : (
        <Table label="Upcoming tests" className="min-w-0">
          <thead><tr><th>Time</th><th>Test</th><th>Batch</th><th>Duration</th><th>Invited</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {weekExams.map((exam) => <tr key={exam.id}>
              <td><span className="block text-xs text-orbit-muted">{exam.scheduled_at ? formatDay(exam.scheduled_at) : 'Date not set'}</span><span className="block font-medium text-orbit-ink">{exam.scheduled_at ? formatTime(exam.scheduled_at) : '—'}</span></td>
              <td><span className="font-medium text-orbit-ink">{exam.title}</span><span className="mt-0.5 block text-xs text-orbit-muted">{exam.subject}</span></td>
              <td>{exam.batches?.name ?? '—'}</td>
              <td>{exam.duration_minutes} min</td>
              <td>{exam.enrollmentCount ?? '—'}</td>
              <td><Badge variant={exam.status === 'active' ? 'sage' : 'saf'}>{exam.status === 'active' ? 'Live' : 'Scheduled'}</Badge></td>
              <td><Link className="ui-link text-sm" href="/teacher/exams">Manage</Link></td>
            </tr>)}
          </tbody>
        </Table>
      )}

      <p className="text-xs text-orbit-muted">Schedule dates are shown in your local timezone.</p>
    </div>
  );
}
