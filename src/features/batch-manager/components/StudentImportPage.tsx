'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, FileUp, Mail, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useBatches } from '../hooks/useBatches';
import { supabase } from '@/shared/services/supabase-client';
import { Button } from '@/shared/components/ui/Button';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Spinner } from '@/shared/components/ui/Spinner';

type DraftRow = { full_name: string; email: string; roll_number: string; issues: string[] };
type ImportRow = {
  row_id: string;
  row_number: number;
  full_name: string;
  email: string;
  roll_number: string | null;
  row_state: 'ready' | 'invalid' | 'duplicate' | 'invited' | 'accepted' | 'failed';
  issues: string[];
  error_message: string | null;
};

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      row.push(cell.trim());
      cell = '';
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.');
  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

function normalizeCsv(source: string): DraftRow[] {
  const [header = [], ...body] = parseCsv(source);
  const columns = header.map((value) => value.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const nameIndex = columns.findIndex((value) => ['name', 'full_name', 'student_name'].includes(value));
  const emailIndex = columns.indexOf('email');
  const rollIndex = columns.findIndex((value) => ['roll', 'roll_number', 'student_id'].includes(value));
  if (nameIndex < 0 || emailIndex < 0) throw new Error('CSV needs a header row with name/full_name and email columns.');
  if (body.length > 300) throw new Error('Keep each import to 300 students or fewer.');

  const seenEmails = new Set<string>();
  return body.map((cells) => {
    const full_name = cells[nameIndex]?.trim() ?? '';
    const email = (cells[emailIndex]?.trim() ?? '').toLowerCase();
    const roll_number = rollIndex >= 0 ? (cells[rollIndex]?.trim() ?? '') : '';
    const issues: string[] = [];
    if (full_name.length < 2) issues.push('Name must contain at least 2 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issues.push('Enter a valid email address.');
    if (roll_number.length > 80) issues.push('Roll number must be 80 characters or fewer.');
    if (email && seenEmails.has(email)) issues.push('Duplicate email in this file.');
    if (email) seenEmails.add(email);
    return { full_name, email, roll_number, issues };
  });
}

const statusLabel: Record<ImportRow['row_state'], string> = {
  ready: 'Ready', invalid: 'Needs correction', duplicate: 'Already in Orbit',
  invited: 'Invitation sent', accepted: 'Joined', failed: 'Invite failed',
};

export function StudentImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { batches, loading: batchesLoading } = useBatches();
  const [batchId, setBatchId] = useState('');
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [savedRows, setSavedRows] = useState<ImportRow[]>([]);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [invitationsAvailable, setInvitationsAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!batchId && batches.length) setBatchId(batches[0].id);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [batchId, batches]);

  useEffect(() => {
    let active = true;
    void fetch('/api/teacher/students/import', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { invitationsAvailable?: boolean; error?: string };
        if (!response.ok) throw new Error(result.error ?? 'Could not check invitation availability.');
        if (active) setInvitationsAvailable(Boolean(result.invitationsAvailable));
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Could not check invitation availability.');
      });
    return () => { active = false; };
  }, []);

  const readyRows = useMemo(() => savedRows.filter((row) => row.row_state === 'ready' || row.row_state === 'failed'), [savedRows]);
  const allReadySelected = readyRows.length > 0 && readyRows.every((row) => selectedRowIds.includes(row.row_id));

  const readFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 1_000_000) {
      toast.error('CSV must be 1 MB or smaller.');
      return;
    }
    try {
      const rows = normalizeCsv(await file.text());
      if (!rows.length) throw new Error('No student rows were found in the CSV.');
      setDraftRows(rows);
      setFileName(file.name);
      setJobId(null);
      setSavedRows([]);
      setSelectedRowIds([]);
      setErrorMessage('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read this CSV.');
    }
  };

  const loadJobRows = async (id: string) => {
    const { data, error } = await supabase.rpc('get_student_import_rows', { p_job_id: id });
    if (error) throw error;
    const rows = (data ?? []) as ImportRow[];
    setSavedRows(rows);
    setSelectedRowIds(rows.filter((row) => row.row_state === 'ready' || row.row_state === 'failed').map((row) => row.row_id));
  };

  const savePreview = async () => {
    if (!batchId || !draftRows.length) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase.rpc('create_student_import_job', {
        p_batch_id: batchId,
        p_rows: draftRows.map(({ full_name, email, roll_number }) => ({ full_name, email, roll_number })),
      });
      if (error) throw error;
      const id = String(data);
      setJobId(id);
      await loadJobRows(id);
      toast.success('Import preview saved. No invitations have been sent.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save the import preview.');
    } finally {
      setLoading(false);
    }
  };

  const sendInvitations = async () => {
    if (!jobId || !selectedRowIds.length) return;
    if (!window.confirm(`Send ${selectedRowIds.length} invitation email${selectedRowIds.length === 1 ? '' : 's'} through Clerk? Students join this batch only after accepting.`)) return;
    setSending(true);
    setErrorMessage('');
    try {
      const response = await fetch('/api/teacher/students/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, rowIds: selectedRowIds }),
      });
      const result = await response.json() as { error?: string; outcomes?: Array<{ state: string; message?: string }> };
      if (!response.ok) throw new Error(result.error ?? 'Invitation request failed.');
      await loadJobRows(jobId);
      const sentCount = result.outcomes?.filter((outcome) => outcome.state === 'invited').length ?? 0;
      const failedCount = result.outcomes?.filter((outcome) => outcome.state === 'failed').length ?? 0;
      if (sentCount) toast.success(`${sentCount} invitation${sentCount === 1 ? '' : 's'} sent.`);
      if (failedCount) toast.error(`${failedCount} invitation${failedCount === 1 ? '' : 's'} could not be sent.`);
      if (result.outcomes?.some((outcome) => outcome.state === 'unknown')) {
        setErrorMessage('Some invitation outcomes could not be recorded. Refresh before retrying; do not resend those rows until the status is confirmed.');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not send invitations.');
    } finally {
      setSending(false);
    }
  };

  const toggleAll = () => setSelectedRowIds(allReadySelected ? [] : readyRows.map((row) => row.row_id));
  const toggleRow = (id: string) => setSelectedRowIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);

  return (
    <div className="space-y-6">
      <Link className="ui-link inline-flex items-center gap-1 text-sm" href="/teacher/batches"><ArrowLeft className="h-4 w-4" /> Batches & students</Link>
      <PageHeader title="Import students" description="Review a CSV preview, then send Clerk invitations only to the rows you select." />

      <section className="ui-card space-y-5 p-5" aria-label="Import setup">
        <div className="grid gap-4 md:grid-cols-[minmax(220px,0.8fr)_1.2fr]">
          <label className="block text-sm font-medium text-orbit-ink">
            Add to batch
            <select value={batchId} onChange={(event) => setBatchId(event.target.value)} disabled={batchesLoading || !batches.length} className="ui-input mt-1.5 w-full">
              {batches.length ? batches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>) : <option value="">Create a batch first</option>}
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => { void readFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            <Button variant="secondary" icon={<FileUp className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>Choose CSV</Button>
            {fileName && <span className="text-sm text-orbit-muted">{fileName}</span>}
            <a className="ui-link ml-auto text-sm" href="data:text/csv;charset=utf-8,name%2Cemail%2Croll_number%0A" download="orbit-students-template.csv">Download CSV template</a>
          </div>
        </div>
        <p className="text-xs text-orbit-muted">Required columns: <code>name</code> or <code>full_name</code>, and <code>email</code>. Optional: <code>roll_number</code>. Maximum 300 rows / 1 MB. Invitation acceptance is required before enrollment is activated.</p>
        {draftRows.length > 0 && !jobId && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-orbit-line pt-4">
              <p className="text-sm font-medium text-orbit-ink">{draftRows.length} rows ready for review</p>
              <Button loading={loading} disabled={!batchId} icon={<Upload className="h-4 w-4" />} onClick={() => void savePreview()}>Save preview</Button>
            </div>
            <div className="max-h-[420px] overflow-auto rounded-lg border border-orbit-line">
              <table className="w-full min-w-0 text-left text-sm">
                <thead className="sticky top-0 bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Roll number</th><th className="px-3 py-2">Local checks</th></tr></thead>
                <tbody className="divide-y divide-orbit-line">{draftRows.map((row, index) => <tr key={`${row.email}-${index}`}><td className="px-3 py-2 text-orbit-muted">{index + 1}</td><td className="px-3 py-2 font-medium text-orbit-ink">{row.full_name || '—'}</td><td className="px-3 py-2 text-orbit-muted">{row.email || '—'}</td><td className="px-3 py-2 text-orbit-muted">{row.roll_number || '—'}</td><td className="px-3 py-2">{row.issues.length ? <span className="text-xs text-orbit-clay-ink">{row.issues.join(' ')}</span> : <span className="inline-flex items-center gap-1 text-xs text-orbit-sage-ink"><CheckCircle2 className="h-3.5 w-3.5" /> Looks good</span>}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {jobId && (
        <section className="ui-card space-y-4 p-5" aria-label="Saved import job">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h2 className="font-display text-xl font-semibold text-orbit-ink">Import preview saved</h2><p className="mt-1 text-sm text-orbit-muted">Job {jobId}. Invalid or existing accounts are excluded from invitations.</p></div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => { setJobId(null); setSavedRows([]); setDraftRows([]); }}>New import</Button>
              <Button loading={sending} disabled={!invitationsAvailable || selectedRowIds.length === 0} icon={<Mail className="h-4 w-4" />} onClick={() => void sendInvitations()}>
                Send {selectedRowIds.length} invitation{selectedRowIds.length === 1 ? '' : 's'}
              </Button>
            </div>
          </div>
          {invitationsAvailable === false && <p className="flex items-start gap-2 rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> Server-side Clerk invitations are not configured. Preview and validation work; sending is disabled.</p>}
          {invitationsAvailable === null && <p className="flex items-center gap-2 text-sm text-orbit-muted"><Spinner size="sm" /> Checking invitation availability…</p>}
          <label className="flex items-center gap-2 text-sm text-orbit-muted"><input type="checkbox" checked={allReadySelected} onChange={toggleAll} /> Select all ready / retryable rows ({readyRows.length})</label>
          <div className="max-h-[480px] overflow-auto rounded-lg border border-orbit-line">
            <table className="w-full min-w-0 text-left text-sm">
              <thead className="sticky top-0 bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-3 py-2">Select</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Roll</th><th className="px-3 py-2">Status / issue</th></tr></thead>
              <tbody className="divide-y divide-orbit-line">{savedRows.map((row) => {
                const canSend = row.row_state === 'ready' || row.row_state === 'failed';
                return <tr key={row.row_id}><td className="px-3 py-2"><input aria-label={`Select ${row.full_name}`} type="checkbox" disabled={!canSend || sending} checked={selectedRowIds.includes(row.row_id)} onChange={() => toggleRow(row.row_id)} /></td><td className="px-3 py-2 font-medium text-orbit-ink">{row.full_name}</td><td className="px-3 py-2 text-orbit-muted">{row.email}</td><td className="px-3 py-2 text-orbit-muted">{row.roll_number || '—'}</td><td className="px-3 py-2"><span className={row.row_state === 'ready' || row.row_state === 'invited' || row.row_state === 'accepted' ? 'text-orbit-sage-ink' : 'text-orbit-clay-ink'}>{statusLabel[row.row_state]}</span>{(row.issues.length > 0 || row.error_message) && <span className="ml-2 text-xs text-orbit-muted">{[...row.issues, row.error_message].filter(Boolean).join(' ')}</span>}</td></tr>;
              })}</tbody>
            </table>
          </div>
          <p className="text-xs text-orbit-muted">Invitations are sent by Clerk after you confirm. A student is enrolled only after accepting the invite and completing account setup.</p>
        </section>
      )}

      {errorMessage && <p role="alert" className="rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">{errorMessage}</p>}
      {!batchesLoading && !batches.length && <div className="ui-card p-5 text-sm text-orbit-muted">Create a batch before importing students. <Link className="ui-link" href="/teacher/batches">Open batches</Link>.</div>}
    </div>
  );
}
