'use client';

import { Check, Clock3, UserRoundPlus, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Spinner } from '@/shared/components/ui/Spinner';
import type { BatchJoinRequest } from '../types/batch.types';

interface JoinRequestsPanelProps {
  requests: BatchJoinRequest[];
  loading: boolean;
  busyRequestId: string | null;
  onDecide: (request: BatchJoinRequest, decision: 'approved' | 'rejected') => void;
}

export function JoinRequestsPanel({ requests, loading, busyRequestId, onDecide }: JoinRequestsPanelProps) {
  return (
    <Card padding={false}>
      <CardHeader
        title="Join requests"
        description="Review students asking to join this batch."
        action={<Badge variant={requests.length ? 'saf' : 'gray'}>{requests.length} pending</Badge>}
        className="px-5 py-4"
      />
      <div className="border-t border-orbit-line">
        {loading ? (
          <div className="grid min-h-36 place-items-center" aria-label="Loading join requests">
            <Spinner />
          </div>
        ) : requests.length === 0 ? (
          <EmptyState
            icon={UserRoundPlus}
            title="No pending requests"
            description="New student requests for this batch will appear here."
          />
        ) : (
          <ul className="divide-y divide-orbit-line">
            {requests.map((request) => (
              <li key={request.request_id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-orbit-pine-bg text-orbit-pine">
                  <UserRoundPlus className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-orbit-ink">{request.student_name}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-orbit-muted">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Requested {new Date(request.requested_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </p>
                </div>
                <div className="flex gap-2 sm:shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={busyRequestId === request.request_id}
                    disabled={busyRequestId !== null}
                    icon={<Check className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onDecide(request, 'approved')}
                  >
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busyRequestId !== null}
                    icon={<X className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onDecide(request, 'rejected')}
                  >
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
