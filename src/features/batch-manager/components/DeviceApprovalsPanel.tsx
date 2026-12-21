'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Laptop2, RefreshCw, ShieldX } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { decideStudentDeviceRequest, fetchStudentDeviceApprovals } from '../services/batch-manager.service';
import type { StudentDeviceApproval } from '../types/batch.types';

export function DeviceApprovalsPanel({ batchId }: { batchId: string }) {
  const [requests, setRequests] = useState<StudentDeviceApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setRequests(await fetchStudentDeviceApprovals(batchId));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load device requests.');
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const decide = async (request: StudentDeviceApproval, decision: 'approved' | 'rejected') => {
    setBusyId(request.request_id);
    try {
      const state = await decideStudentDeviceRequest(request.request_id, decision);
      setRequests((rows) => rows.map((row) => row.request_id === request.request_id
        ? { ...row, request_status: state as StudentDeviceApproval['request_status'], reviewed_at: new Date().toISOString() }
        : row));
      toast.success(decision === 'approved' ? 'Device approval granted.' : 'Device request declined.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the request.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = requests.filter((request) => request.request_status === 'pending').length;

  return (
    <Card padding={false}>
      <CardHeader
        title="Device approvals"
        description="Review student-requested browser installs. This is a lightweight review signal, not hardware fingerprinting."
        action={<Button size="sm" variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void refresh()}>Refresh</Button>}
      />
      {loading ? <div className="grid min-h-24 place-items-center"><Spinner /></div> : loadError ? (
        <div role="alert" className="m-4 rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">
          {loadError}<p className="mt-1 text-xs">The device-approval migration must be applied before this panel can load.</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-orbit-muted">No device requests for this batch yet.</div>
      ) : (
        <div className="divide-y divide-orbit-line">
          {requests.map((request) => (
              <article key={request.request_id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <Laptop2 aria-hidden="true" className="h-5 w-5 shrink-0 text-orbit-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-orbit-ink">{request.student_name} <span className="font-normal text-orbit-muted">· {request.device_label}</span></p>
                <p className="mt-1 text-xs text-orbit-muted">{request.student_email || 'No email on record'} · requested {new Date(request.requested_at).toLocaleDateString('en-IN')}</p>
                {request.rejection_reason && <p className="mt-1 text-xs text-orbit-clay-ink">{request.rejection_reason}</p>}
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${request.request_status === 'approved' ? 'bg-orbit-sage-bg text-orbit-sage-ink' : request.request_status === 'pending' ? 'bg-orbit-saf-bg text-orbit-saf-ink' : 'bg-orbit-clay-bg text-orbit-clay-ink'}`}>
                {request.request_status === 'pending' ? 'Needs review' : request.request_status}
              </span>
              {request.request_status === 'pending' && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={busyId === request.request_id} icon={<Check className="h-4 w-4" />} onClick={() => void decide(request, 'approved')}>Approve</Button>
                  <Button size="sm" variant="ghost" disabled={busyId === request.request_id} icon={<ShieldX className="h-4 w-4" />} onClick={() => void decide(request, 'rejected')}>Decline</Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <div className="border-t border-orbit-line bg-orbit-bg/60 px-5 py-3 text-xs text-orbit-muted">
        {pendingCount} pending request{pendingCount === 1 ? '' : 's'}. Approving here does not enable exam gating unless a test access policy explicitly requires it.
      </div>
    </Card>
  );
}
