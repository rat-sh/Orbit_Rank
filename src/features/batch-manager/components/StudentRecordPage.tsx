'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, ClipboardCheck, Laptop2, Mail, Phone, UserRound } from 'lucide-react';
import { supabase } from '@/shared/services/supabase-client';
import { Badge } from '@/shared/components/ui/Badge';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Spinner } from '@/shared/components/ui/Spinner';

type StudentRecord = {
  student: { id: string; full_name: string; email: string | null; phone: string | null; created_at: string; roll_number: string | null };
  batches: Array<{ id: string; name: string; subject: string | null; is_active: boolean; enrolled_at: string }>;
  results: Array<{ exam_id: string; exam_title: string; submitted_at: string; total_score: number | null; total_marks: number; grading_status: 'pending' | 'completed'; results_released_at: string | null }>;
  notes: Array<{ batch_id: string; batch_name: string; note: string; updated_at: string }>;
  devices: Array<{ batch_id: string; batch_name: string; device_label: string; status: string; requested_at: string; reviewed_at: string | null }>;
};

export function StudentRecordPage({ studentId }: { studentId: string }) {
  const [record, setRecord] = useState<StudentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('get_teacher_student_record', { p_student_id: studentId });
        if (error) throw error;
        if (active) setRecord(data as StudentRecord);
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Could not load this student record.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [studentId]);

  if (loading) return <div className="grid min-h-72 place-items-center"><Spinner size="lg" /></div>;
  if (errorMessage || !record) return <div className="space-y-4"><Link className="ui-link inline-flex items-center gap-1 text-sm" href="/teacher/batches"><ArrowLeft className="h-4 w-4" /> Batches & students</Link><div role="alert" className="ui-card p-5 text-sm text-orbit-clay-ink">{errorMessage || 'Student record not found. This student may no longer be in one of your batches.'}</div></div>;

  const { student } = record;
  return (
    <div className="space-y-6">
      <Link className="ui-link inline-flex items-center gap-1 text-sm" href="/teacher/batches"><ArrowLeft className="h-4 w-4" /> Batches & students</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <UserRound aria-hidden="true" className="h-6 w-6 shrink-0 text-orbit-pine" />
          <div><p className="text-xs font-semibold uppercase tracking-wide text-orbit-muted">Student record</p><h1 className="mt-1 font-display text-3xl font-semibold text-orbit-ink">{student.full_name}</h1><p className="mt-1 text-sm text-orbit-muted">{student.roll_number ? `Roll ${student.roll_number}` : 'No roll number on file'}</p></div>
        </div>
        <Link className="ui-btn ui-btn--secondary ui-btn--sm" href="/teacher/results"><BarChart3 className="h-4 w-4" />All results</Link>
      </header>

      <div className="grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-4">
          <Card padding={false}>
            <CardHeader title="Profile" description={`Orbit account since ${new Date(student.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`} />
            <div className="space-y-3 px-5 pb-5">
              <p className="flex items-center gap-2 text-sm text-orbit-ink"><Mail className="h-4 w-4 text-orbit-muted" />{student.email || 'No email on file'}</p>
              <p className="flex items-center gap-2 text-sm text-orbit-ink"><Phone className="h-4 w-4 text-orbit-muted" />{student.phone || 'No phone on file'}</p>
            </div>
          </Card>
          <Card padding={false}>
            <CardHeader title="Batches" description={`${record.batches.length} batch${record.batches.length === 1 ? '' : 'es'} in common`} />
            <div className="divide-y divide-orbit-line">
              {record.batches.map((batch) => <div key={batch.id} className="flex items-center justify-between gap-3 px-5 py-3"><div><p className="text-sm font-medium text-orbit-ink">{batch.name}</p><p className="mt-0.5 text-xs text-orbit-muted">{batch.subject || 'No subject'} · joined {new Date(batch.enrolled_at).toLocaleDateString('en-IN')}</p></div><Badge size="sm" variant={batch.is_active ? 'sage' : 'clay'}>{batch.is_active ? 'Active' : 'Removed'}</Badge></div>)}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card padding={false}>
            <CardHeader title="Recent test results" description="Only tests owned by you are shown." />
            {record.results.length ? <div className="divide-y divide-orbit-line">{record.results.map((result) => <div key={`${result.exam_id}:${result.submitted_at}`} className="flex flex-wrap items-center gap-3 px-5 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-orbit-ink">{result.exam_title}</p><p className="mt-0.5 text-xs text-orbit-muted">Submitted {new Date(result.submitted_at).toLocaleDateString('en-IN')}</p></div>{result.results_released_at ? <span className="text-sm font-semibold text-orbit-ink">{result.total_score ?? 0} / {result.total_marks}</span> : <Badge size="sm" variant="saf">Grading pending</Badge>}</div>)}</div> : <div className="px-5 py-8 text-sm text-orbit-muted">No submitted tests yet.</div>}
          </Card>
          <Card padding={false}>
            <CardHeader title="Device requests" description="Install labels only; no hardware fingerprint or location is collected." />
            {record.devices.length ? <div className="divide-y divide-orbit-line">{record.devices.map((device, index) => <div key={`${device.batch_id}:${device.device_label}:${index}`} className="flex items-center gap-3 px-5 py-3"><Laptop2 className="h-4 w-4 shrink-0 text-orbit-muted" /><span className="min-w-0 flex-1 truncate text-sm text-orbit-ink">{device.device_label}<span className="ml-2 text-xs text-orbit-muted">{device.batch_name}</span></span><Badge size="sm" variant={device.status === 'approved' ? 'sage' : device.status === 'pending' ? 'saf' : 'clay'}>{device.status}</Badge></div>)}</div> : <div className="px-5 py-6 text-sm text-orbit-muted">No device requests on file.</div>}
          </Card>
          <Card padding={false}>
            <CardHeader title="Private teacher notes" description="Visible only to you, for batches you own." />
            {record.notes.length ? <div className="divide-y divide-orbit-line">{record.notes.map((note) => <div key={note.batch_id} className="px-5 py-3"><p className="text-xs font-semibold text-orbit-muted">{note.batch_name}</p><p className="mt-1 whitespace-pre-wrap text-sm text-orbit-ink">{note.note}</p><p className="mt-1 text-[11px] text-orbit-muted">Updated {new Date(note.updated_at).toLocaleDateString('en-IN')}</p></div>)}</div> : <div className="flex items-start gap-2 px-5 py-6 text-sm text-orbit-muted"><ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0" />No private notes yet. Add one from the batch roster.</div>}
          </Card>
        </div>
      </div>
    </div>
  );
}
