'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileUp, Plus, RefreshCw, Users, Layers3 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Batch, BatchStudent, BatchFormData } from '../types/batch.types';
import {
  fetchBatchesAndStudents,
  fetchBatchJoinRequests,
  fetchStudents,
  decideBatchJoinRequest,
  fetchTeacherStudentNotes,
  saveTeacherStudentNote,
  createBatchService,
  removeStudentFromBatchService,
  deleteBatchService,
} from '../services/batch-manager.service';

import { BatchGrid } from './BatchGrid';
import { JoinRequestsPanel } from './JoinRequestsPanel';
import { DeviceApprovalsPanel } from './DeviceApprovalsPanel';
import { StudentTable } from './StudentTable';
import { CreateBatchModal } from './CreateBatchModal';
import { StatCard } from '@/shared/components/ui/StatCard';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import type { BatchJoinRequest, TeacherStudentNote } from '../types/batch.types';

const BLANK_BATCH_FORM: BatchFormData = {
  name: '',
  subject: '',
  selectedDays: [],
  classTime: '',
  duration: '1 hour',
  startDate: '',
  endDate: '',
};

export function BatchManagerPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [batchStudents, setBatchStudents] = useState<BatchStudent[]>([]);
  const [joinRequestState, setJoinRequestState] = useState<{ batchId: string; requests: BatchJoinRequest[] } | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [teacherNoteState, setTeacherNoteState] = useState<{ batchId: string; notes: TeacherStudentNote[] } | null>(null);
  const [busyNoteKey, setBusyNoteKey] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [form, setForm] = useState<BatchFormData>({ ...BLANK_BATCH_FORM });
  const [saving, setSaving] = useState(false);
  const selectedBatchDetails = batches.find((batch) => batch.id === selectedBatch);
  const totalStudents = batchStudents.length;
  const joinRequests = joinRequestState?.batchId === selectedBatch ? joinRequestState.requests : [];
  const requestsLoading = selectedBatch !== 'all' && joinRequestState?.batchId !== selectedBatch;
  const teacherNotes = teacherNoteState?.batchId === selectedBatch ? teacherNoteState.notes : [];
  const notesLoading = selectedBatch !== 'all' && teacherNoteState?.batchId !== selectedBatch;

  useEffect(() => {
    if (!user) {
      const timer = window.setTimeout(() => {
        setBatches([]);
        setBatchStudents([]);
        setLoading(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let active = true;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          setLoadError(false);
          const data = await fetchBatchesAndStudents(user.id);
          if (!active) return;
          setBatches(data.batches);
          setBatchStudents(data.students);
        } catch (err) {
          if (!active) return;
          setLoadError(true);
          toast.error('Failed to load batches: ' + (err instanceof Error ? err.message : 'Unknown error'));
        } finally {
          if (active) setLoading(false);
        }
      })();
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reloadKey, user]);

  useEffect(() => {
    if (selectedBatch === 'all') return;

    let active = true;
    void fetchBatchJoinRequests(selectedBatch)
      .then((requests) => {
        if (active) setJoinRequestState({ batchId: selectedBatch, requests });
      })
      .catch((err) => {
        if (!active) return;
        setJoinRequestState({ batchId: selectedBatch, requests: [] });
        toast.error('Failed to load join requests: ' + (err instanceof Error ? err.message : 'Unknown error'));
      });

    void fetchTeacherStudentNotes(selectedBatch)
      .then((notes) => {
        if (active) setTeacherNoteState({ batchId: selectedBatch, notes });
      })
      .catch((err) => {
        if (!active) return;
        setTeacherNoteState({ batchId: selectedBatch, notes: [] });
        toast.error('Failed to load private student notes: ' + (err instanceof Error ? err.message : 'Unknown error'));
      });

    return () => { active = false; };
  }, [selectedBatch]);

  const handleCreateBatch = async () => {
    if (!form.name.trim()) {
      toast.error('Batch name is required.');
      return;
    }
    if (!user) return;
    setSaving(true);

    try {
      const { newBatch, calendarCount } = await createBatchService(user.id, form);
      if (calendarCount > 0) {
        toast.success(`Batch created! ${calendarCount} class sessions added to Calendar.`);
      } else {
        toast.success('Batch created! Students can join with code: ' + newBatch.join_code);
      }
      setBatches((prev) => [newBatch, ...prev]);
      setShowAddBatch(false);
      setForm({ ...BLANK_BATCH_FORM });
    } catch (err) {
      toast.error('Failed to create batch: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveStudent = async (studentId: string, batchId: string, studentName: string) => {
    if (!confirm(`Remove ${studentName} from this batch?`)) return;
    try {
      await removeStudentFromBatchService(studentId, batchId);
      setBatchStudents((prev) => prev.filter((s) => !(s.student_id === studentId && s.batch_id === batchId)));
      setBatches((prev) => prev.map((b) => b.id === batchId ? { ...b, studentCount: Math.max(0, (b.studentCount ?? 1) - 1) } : b));
      toast.success(`${studentName} removed from batch.`);
    } catch (err) {
      toast.error('Failed to remove student: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleJoinRequestDecision = async (request: BatchJoinRequest, decision: 'approved' | 'rejected') => {
    setBusyRequestId(request.request_id);
    try {
      const outcome = await decideBatchJoinRequest(request.request_id, decision);
      setJoinRequestState((previous) => previous?.batchId === selectedBatch
        ? { ...previous, requests: previous.requests.filter((item) => item.request_id !== request.request_id) }
        : previous);
      toast.success(outcome === 'already_decided'
        ? 'This request was already handled.'
        : decision === 'approved'
          ? `${request.student_name} was added to the batch.`
          : 'Join request declined.');

      if (decision === 'approved' && selectedBatch !== 'all') {
        try {
          const students = await fetchStudents(selectedBatch);
          setBatchStudents((previous) => [
            ...previous.filter((student) => student.batch_id !== selectedBatch),
            ...students,
          ]);
          setBatches((previous) => previous.map((batch) => batch.id === selectedBatch
            ? { ...batch, studentCount: students.length }
            : batch));
        } catch {
          toast.error('The request was approved, but the roster could not refresh.');
        }
      }
    } catch (err) {
      toast.error('Could not update join request: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleSaveTeacherNote = async (studentId: string, batchId: string, note: string): Promise<boolean> => {
    if (!user) return false;
    const key = `${batchId}:${studentId}`;
    setBusyNoteKey(key);
    try {
      const savedNote = await saveTeacherStudentNote(user.id, batchId, studentId, note);
      setTeacherNoteState((previous) => {
        if (previous?.batchId !== batchId) return previous;
        const remainingNotes = previous.notes.filter((item) => item.student_id !== studentId);
        return {
          ...previous,
          notes: savedNote.note ? [savedNote, ...remainingNotes] : remainingNotes,
        };
      });
      toast.success(savedNote.note ? 'Private note saved.' : 'Private note removed.');
      return true;
    } catch (err) {
      toast.error('Could not save private note: ' + (err instanceof Error ? err.message : 'Unknown error'));
      return false;
    } finally {
      setBusyNoteKey(null);
    }
  };

  const handleDeleteBatch = async (batchId: string, batchName: string) => {
    if (!confirm(`Delete batch "${batchName}"? This will remove all enrollments and associated calendar schedules.`)) return;
    try {
      await deleteBatchService(batchId);
      setBatches((prev) => prev.filter((b) => b.id !== batchId));
      setBatchStudents((prev) => prev.filter((s) => s.batch_id !== batchId));
      if (selectedBatch === batchId) setSelectedBatch('all');
      toast.success('Batch and its calendar entries deleted.');
    } catch (err) {
      toast.error('Failed to delete batch: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  return (
    <div className="portal-page space-y-8">
      <div className="portal-page__heading flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,2.6vw,2.2rem)] font-semibold leading-tight tracking-tight text-orbit-ink">{selectedBatchDetails?.name ?? 'Batches & students'}</h1>
          <p className="mt-2 text-sm text-orbit-muted">{selectedBatchDetails ? selectedBatchDetails.subject || 'Batch students' : loadError ? 'Batch and roster data unavailable' : `${batches.length} batches · ${totalStudents} students`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/teacher/students/import" className="ui-btn ui-btn--secondary ui-btn--sm"><FileUp className="h-4 w-4" />Import students</Link>
          <button
            onClick={() => setShowAddBatch(true)}
            className="ui-btn ui-btn--primary"
          >
            <Plus className="w-4 h-4" />
            Create Batch
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Students" value={loadError ? '—' : totalStudents} icon={Users} iconBg="bg-orbit-sage-bg" iconColor="text-orbit-sage-ink" />
        <StatCard label="Batches" value={loadError ? '—' : batches.length} icon={Layers3} iconBg="bg-orbit-pine-bg" iconColor="text-orbit-pine" />
      </div>

      {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>Batch data could not be loaded. Empty results would be misleading until the connection recovers.</span><Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => setReloadKey((key) => key + 1)}>Retry</Button></div>}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="md" />
        </div>
      ) : loadError ? null : (
        selectedBatch === 'all' ? (
          <BatchGrid
            batches={batches}
            onDeleteBatch={handleDeleteBatch}
            onOpenCreate={() => setShowAddBatch(true)}
            onOpenBatch={setSelectedBatch}
          />
        ) : selectedBatchDetails ? (
          <div className="space-y-4">
            <button type="button" onClick={() => setSelectedBatch('all')} className="ui-btn ui-btn--ghost ui-btn--sm"><ArrowLeft className="h-4 w-4" /> All batches</button>
            <div className="ui-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div><h2 className="font-display text-xl font-semibold text-orbit-ink">{selectedBatchDetails.name}</h2><p className="mt-1 text-sm text-orbit-muted">{selectedBatchDetails.studentCount ?? 0} enrolled students{selectedBatchDetails.subject ? ` · ${selectedBatchDetails.subject}` : ''}</p></div>
              <div className="rounded-lg border border-orbit-line bg-orbit-bg px-4 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-orbit-muted">Join code</p><p className="font-mono font-semibold tracking-wider text-orbit-ink">{selectedBatchDetails.join_code}</p></div>
            </div>
          </div>
        ) : null
      )}

      {!loading && !loadError && batches.length > 0 && selectedBatch !== 'all' && (
        <>
          <JoinRequestsPanel
            requests={joinRequests}
            loading={requestsLoading}
            busyRequestId={busyRequestId}
            onDecide={(request, decision) => void handleJoinRequestDecision(request, decision)}
          />
          <DeviceApprovalsPanel batchId={selectedBatch} />
          <StudentTable
            batches={batches}
            students={batchStudents}
            selectedBatch={selectedBatch}
            onSelectBatch={setSelectedBatch}
            onRemoveStudent={handleRemoveStudent}
            notes={teacherNotes}
            notesLoading={notesLoading}
            notesEnabled={selectedBatch !== 'all'}
            busyNoteKey={busyNoteKey}
            onSaveNote={handleSaveTeacherNote}
          />
        </>
      )}

      {showAddBatch && (
        <CreateBatchModal
          form={form}
          saving={saving}
          setForm={setForm}
          onCreateBatch={handleCreateBatch}
          onClose={() => { setShowAddBatch(false); setForm({ ...BLANK_BATCH_FORM }); }}
        />
      )}
    </div>
  );
}
