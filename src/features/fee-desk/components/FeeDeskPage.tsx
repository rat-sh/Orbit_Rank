'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, Banknote, CalendarDays, Check, CircleDollarSign,
  ClipboardList, FileBarChart2, MessageSquareText, Plus, Receipt, Settings2, WalletCards,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/shared/services/supabase-client';
import { useBatches } from '@/features/batch-manager/hooks/useBatches';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Spinner } from '@/shared/components/ui/Spinner';

type BatchInfo = { id: string; name: string; subject: string | null };
type FeePlan = { id: string; batch_id: string; name: string; amount_minor: number; currency: string; cadence: string; due_day: number | null; active: boolean };
type FeeInvoice = { id: string; batch_id: string; batch_name: string; student_id: string; student_name: string; plan_name: string; period_start: string; period_end: string; due_date: string; amount_minor: number; paid_minor: number; balance_minor: number; currency: string; status: 'paid' | 'due' | 'overdue'; days_overdue: number };
type FeeClaim = { id: string; invoice_id: string; batch_id: string; batch_name: string; student_id: string; student_name: string; amount_minor: number; currency: string; method_label: string | null; reference_text: string | null; status: 'pending' | 'confirmed' | 'rejected'; teacher_note: string | null; submitted_at: string };
type LedgerEntry = { id: string; invoice_id: string; batch_id: string; batch_name: string; student_id: string; student_name: string; entry_type: 'payment' | 'refund' | 'waiver'; amount_minor: number; currency: string; note: string | null; recorded_at: string };
type PaymentMethod = { id: string; batch_id: string; label: string; method_type: 'upi' | 'bank' | 'cash' | 'other'; instructions: string; enabled: boolean };
type FeeRule = { batch_id: string; block_exam_entry: boolean; grace_days: number };
type FeeMessage = { id: string; batch_id: string; batch_name: string; body: string; created_at: string };
type FeeDeskData = { batches: BatchInfo[]; plans: FeePlan[]; invoices: FeeInvoice[]; claims: FeeClaim[]; ledger: LedgerEntry[]; methods: PaymentMethod[]; rules: FeeRule[]; messages: FeeMessage[] };
type FeeView = 'overview' | 'dues' | 'claims' | 'record' | 'profiles' | 'plans' | 'rules' | 'methods' | 'daybook' | 'reports' | 'messages';

const VIEWS: Array<{ id: FeeView; label: string; icon: typeof WalletCards }> = [
  { id: 'overview', label: 'Overview', icon: WalletCards }, { id: 'dues', label: 'Dues board', icon: ClipboardList },
  { id: 'claims', label: 'Claims', icon: Check }, { id: 'record', label: 'Record payment', icon: Banknote },
  { id: 'profiles', label: 'Student profiles', icon: Receipt }, { id: 'plans', label: 'Fee plans', icon: CalendarDays },
  { id: 'rules', label: 'Access rules', icon: Settings2 }, { id: 'methods', label: 'Payment methods', icon: CircleDollarSign },
  { id: 'daybook', label: 'Day book', icon: ArrowDownLeft }, { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'messages', label: 'Messages', icon: MessageSquareText },
];

const emptyData: FeeDeskData = { batches: [], plans: [], invoices: [], claims: [], ledger: [], methods: [], rules: [], messages: [] };
const currencyDigits = (currency: string) => {
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; }
  catch { return 2; }
};
const toMinor = (value: string, currency = 'INR') => Math.round(Number(value) * 10 ** currencyDigits(currency));
const fromMinor = (minor: number, currency: string) => (minor / 10 ** currencyDigits(currency)).toFixed(currencyDigits(currency));
const formatMoney = (minor: number, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format((minor || 0) / 10 ** currencyDigits(currency));
const todayIso = () => new Date().toISOString().slice(0, 10);

export function FeeDeskPage() {
  const { batches, loading: batchesLoading } = useBatches();
  const [view, setView] = useState<FeeView>('overview');
  const [batchFilter, setBatchFilter] = useState('all');
  const [data, setData] = useState<FeeDeskData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [search, setSearch] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [entryType, setEntryType] = useState<'payment' | 'refund' | 'waiver'>('payment');
  const [paymentNote, setPaymentNote] = useState('');
  const [claimNotes, setClaimNotes] = useState<Record<string, string>>({});
  const [planForm, setPlanForm] = useState({ batch_id: '', name: '', amount: '', currency: 'INR', cadence: 'monthly', due_day: '5' });
  const [invoicePeriod, setInvoicePeriod] = useState({ start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10), end: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10), due: todayIso() });
  const [methodForm, setMethodForm] = useState({ batch_id: '', label: '', method_type: 'upi' as PaymentMethod['method_type'], instructions: '' });
  const [ruleDrafts, setRuleDrafts] = useState<Record<string, { enabled: boolean; grace: string }>>({});
  const [messageDraft, setMessageDraft] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const { data: result, error } = await supabase.rpc('get_teacher_fee_desk', { p_batch_id: batchFilter === 'all' ? null : batchFilter });
      if (error) throw error;
      const next = (result as FeeDeskData | null) ?? emptyData;
      setData(next);
      setRuleDrafts(Object.fromEntries(next.batches.map((batch) => {
        const rule = next.rules.find((item) => item.batch_id === batch.id);
        return [batch.id, { enabled: rule?.block_exam_entry ?? false, grace: String(rule?.grace_days ?? 7) }];
      })));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load the Fee Desk.');
    } finally {
      setLoading(false);
    }
  }, [batchFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (batches.length && !planForm.batch_id) setPlanForm((form) => ({ ...form, batch_id: batches[0].id }));
      if (batches.length && !methodForm.batch_id) setMethodForm((form) => ({ ...form, batch_id: batches[0].id }));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [batches, planForm.batch_id, methodForm.batch_id]);

  const visibleInvoices = useMemo(() => data.invoices.filter((invoice) => {
    const matches = `${invoice.student_name} ${invoice.batch_name} ${invoice.plan_name}`.toLowerCase().includes(search.toLowerCase());
    return matches && (batchFilter === 'all' || invoice.batch_id === batchFilter);
  }), [data.invoices, search, batchFilter]);
  const visibleClaims = data.claims.filter((claim) => batchFilter === 'all' || claim.batch_id === batchFilter);
  const pendingClaims = visibleClaims.filter((claim) => claim.status === 'pending');
  const overdue = visibleInvoices.filter((invoice) => invoice.status === 'overdue');
  const outstanding = visibleInvoices.filter((invoice) => invoice.balance_minor > 0);
  const selectedInvoice = visibleInvoices.find((invoice) => invoice.id === selectedInvoiceId) ?? null;

  const runAction = async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    setErrorMessage('');
    try {
      await action();
      toast.success(successMessage);
      await reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The Fee Desk action failed.';
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = () => {
    if (!selectedInvoice || !Number.isFinite(toMinor(paymentAmount, selectedInvoice.currency)) || toMinor(paymentAmount, selectedInvoice.currency) <= 0) return;
    void runAction(async () => {
      const { error } = await supabase.rpc('record_teacher_fee_entry', {
        p_invoice_id: selectedInvoice.id, p_entry_type: entryType, p_amount_minor: toMinor(paymentAmount, selectedInvoice.currency), p_note: paymentNote.trim() || null,
      });
      if (error) throw error;
      setPaymentAmount(''); setPaymentNote('');
    }, `${entryType === 'payment' ? 'Payment' : entryType === 'refund' ? 'Refund' : 'Waiver'} added to the ledger.`);
  };

  const savePlan = () => {
    if (!planForm.batch_id || !planForm.name.trim() || toMinor(planForm.amount, planForm.currency) <= 0) return;
    void runAction(async () => {
      const { error } = await supabase.rpc('save_teacher_fee_plan', {
        p_plan_id: null, p_batch_id: planForm.batch_id, p_name: planForm.name.trim(),
        p_amount_minor: toMinor(planForm.amount, planForm.currency), p_currency: planForm.currency.toUpperCase(),
        p_cadence: planForm.cadence, p_due_day: planForm.due_day ? Number(planForm.due_day) : null, p_active: true,
      });
      if (error) throw error;
      setPlanForm((form) => ({ ...form, name: '', amount: '' }));
    }, 'Fee plan saved.');
  };

  const generateInvoices = (plan: FeePlan) => void runAction(async () => {
    const { error } = await supabase.rpc('generate_teacher_fee_invoices', {
      p_plan_id: plan.id, p_period_start: invoicePeriod.start, p_period_end: invoicePeriod.end, p_due_date: invoicePeriod.due,
    });
    if (error) throw error;
  }, 'Invoice generation completed. Existing invoices were left unchanged.');

  const handleClaim = (claim: FeeClaim, decision: 'confirmed' | 'rejected') => void runAction(async () => {
    const { error } = await supabase.rpc('decide_teacher_fee_claim', { p_claim_id: claim.id, p_decision: decision, p_note: claimNotes[claim.id]?.trim() || null });
    if (error) throw error;
  }, decision === 'confirmed' ? 'Claim confirmed and posted to the ledger.' : 'Claim rejected.');

  const saveMethod = () => void runAction(async () => {
    const { error } = await supabase.rpc('save_teacher_payment_method', {
      p_method_id: null, p_batch_id: methodForm.batch_id, p_label: methodForm.label.trim(),
      p_method_type: methodForm.method_type, p_instructions: methodForm.instructions.trim(), p_enabled: true,
    });
    if (error) throw error;
    setMethodForm((form) => ({ ...form, label: '', instructions: '' }));
  }, 'Payment method saved.');

  const saveRule = (batch: BatchInfo) => void runAction(async () => {
    const draft = ruleDrafts[batch.id] ?? { enabled: false, grace: '7' };
    const { error } = await supabase.rpc('save_teacher_fee_access_rule', {
      p_batch_id: batch.id, p_block_exam_entry: draft.enabled, p_grace_days: Number(draft.grace),
    });
    if (error) throw error;
  }, 'Access rule saved.');

  const postMessage = () => {
    if (!batchFilter || batchFilter === 'all' || !messageDraft.trim()) return;
    void runAction(async () => {
      const { error } = await supabase.rpc('post_teacher_fee_message', { p_batch_id: batchFilter, p_body: messageDraft.trim() });
      if (error) throw error;
      setMessageDraft('');
    }, 'In-app fee message posted to this batch.');
  };

  const currencyTotals = useMemo(() => {
    const totals = new Map<string, number>();
    data.ledger.forEach((entry) => totals.set(entry.currency, (totals.get(entry.currency) ?? 0) + (entry.entry_type === 'refund' ? -entry.amount_minor : entry.amount_minor)));
    return [...totals.entries()];
  }, [data.ledger]);

  const downloadReport = () => {
    const rows = [['student', 'batch', 'plan', 'due_date', 'amount_minor', 'paid_minor', 'balance_minor', 'currency', 'status'],
      ...visibleInvoices.map((invoice) => [invoice.student_name, invoice.batch_name, invoice.plan_name, invoice.due_date, String(invoice.amount_minor), String(invoice.paid_minor), String(invoice.balance_minor), invoice.currency, invoice.status])];
    const csv = rows.map((row) => row.map((cell) => {
      const safe = /^[=+\-@]/.test(cell) ? `'${cell}` : cell;
      return `"${safe.replaceAll('"', '""')}"`;
    }).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'orbit-fee-report.csv'; anchor.click(); URL.revokeObjectURL(url);
  };

  if ((loading || batchesLoading) && !data.batches.length) return <div className="grid min-h-72 place-items-center"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader title="Fee Desk" description="Track invoices and payment claims with an auditable, minor-unit ledger." action={
        <label className="text-xs font-semibold tracking-wide text-orbit-muted">Batch <select className="ui-input ml-2 min-w-36 text-sm normal-case" value={batchFilter} onChange={(event) => setBatchFilter(event.target.value)}><option value="all">All batches</option>{batches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></label>
      } />
      <nav className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Fee Desk sections">
        {VIEWS.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition ${view === id ? 'bg-orbit-pine text-white' : 'bg-orbit-surface text-orbit-muted hover:bg-orbit-bg hover:text-orbit-ink'}`}><Icon className="h-4 w-4" />{label}</button>)}
      </nav>

      {errorMessage && <div role="alert" className="rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">{errorMessage}<p className="mt-1 text-xs">Fee Desk tables and RPCs are enabled by migration 35; reload after applying it.</p></div>}
      {loading && <div className="flex items-center gap-2 text-sm text-orbit-muted"><Spinner size="sm" />Updating fee data…</div>}

      {view === 'overview' && <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Outstanding invoices" value={outstanding.length} detail="Includes partial balances" />
          <Metric label="Overdue" value={overdue.length} detail="Past due date, balance remains" tone="clay" />
          <Metric label="Claims to review" value={pendingClaims.length} detail="Student-reported payments" tone="saf" />
          <Metric label="Ledger entries" value={data.ledger.length} detail="Payments, refunds and waivers" />
        </div>
        <Card padding={false}><CardHeader title="Collections by currency" description="Calculated from ledger entries; legacy monthly markers are not converted to money." />{currencyTotals.length ? <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">{currencyTotals.map(([currency, total]) => <div key={currency} className="rounded-xl bg-orbit-bg p-4"><p className="text-xs tracking-wide text-orbit-muted">{currency}</p><p className="mt-1 font-display text-2xl font-semibold text-orbit-ink">{formatMoney(total, currency)}</p></div>)}</div> : <EmptyText>No ledger entries yet. Create a plan or record a payment to begin.</EmptyText>}</Card>
        <InvoiceTable invoices={visibleInvoices.slice(0, 8)} onRecord={(invoice) => { setSelectedInvoiceId(invoice.id); setPaymentAmount(fromMinor(invoice.balance_minor, invoice.currency)); setView('record'); }} />
      </div>}

      {view === 'dues' && <div className="space-y-3"><SearchBox value={search} onChange={setSearch} />{visibleInvoices.length ? <InvoiceTable invoices={visibleInvoices} onRecord={(invoice) => { setSelectedInvoiceId(invoice.id); setPaymentAmount(fromMinor(invoice.balance_minor, invoice.currency)); setView('record'); }} /> : <EmptyText>No invoices for this filter. Generate invoices from a fee plan.</EmptyText>}</div>}

      {view === 'claims' && <Card padding={false}><CardHeader title="Payment claims" description="Confirming a claim writes the payment to the append-only ledger." />{visibleClaims.length ? <div className="divide-y divide-orbit-line">{visibleClaims.map((claim) => <article key={claim.id} className="space-y-3 p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium text-orbit-ink">{claim.student_name} · {claim.batch_name}</h3><p className="mt-1 text-sm text-orbit-muted">{formatMoney(claim.amount_minor, claim.currency)} claimed via {claim.method_label || 'unspecified method'} · {new Date(claim.submitted_at).toLocaleDateString('en-IN')}</p>{claim.reference_text && <p className="mt-1 text-xs text-orbit-muted">Reference: {claim.reference_text}</p>}</div><Badge size="sm" variant={claim.status === 'confirmed' ? 'sage' : claim.status === 'pending' ? 'saf' : 'clay'}>{claim.status}</Badge></div>{claim.status === 'pending' && <div className="flex flex-wrap items-center gap-2"><input className="ui-input min-w-48 flex-1" maxLength={1000} value={claimNotes[claim.id] ?? ''} onChange={(event) => setClaimNotes((notes) => ({ ...notes, [claim.id]: event.target.value }))} placeholder="Optional private review note" /><Button size="sm" variant="secondary" disabled={busy} onClick={() => handleClaim(claim, 'confirmed')}>Confirm payment</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => handleClaim(claim, 'rejected')}>Reject</Button></div>}</article>)}</div> : <EmptyText>No payment claims for this batch.</EmptyText>}</Card>}

      {view === 'record' && <Card><CardHeader title="Record a payment or adjustment" description="Amounts are stored as integer minor units. Every entry is validated and attributed to you." /><div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium text-orbit-ink">Invoice<select className="ui-input mt-1.5 w-full" value={selectedInvoiceId} onChange={(event) => { setSelectedInvoiceId(event.target.value); const invoice = visibleInvoices.find((item) => item.id === event.target.value); if (invoice) setPaymentAmount(fromMinor(invoice.balance_minor, invoice.currency)); }}><option value="">Choose an invoice</option>{visibleInvoices.map((invoice) => <option value={invoice.id} key={invoice.id}>{invoice.student_name} · {invoice.plan_name} · {invoice.status} · {formatMoney(invoice.balance_minor, invoice.currency)} due</option>)}</select></label>
        <label className="text-sm font-medium text-orbit-ink">Entry type<select className="ui-input mt-1.5 w-full" value={entryType} onChange={(event) => setEntryType(event.target.value as typeof entryType)}><option value="payment">Payment received</option><option value="refund">Refund</option><option value="waiver">Waiver</option></select></label>
        <label className="text-sm font-medium text-orbit-ink">Amount<input className="ui-input mt-1.5 w-full" type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="0.00" /></label>
        <label className="text-sm font-medium text-orbit-ink">Private note<input className="ui-input mt-1.5 w-full" maxLength={1000} value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} placeholder="Optional receipt or adjustment note" /></label>
      </div>{selectedInvoice && <p className="mt-3 text-sm text-orbit-muted">Balance: <strong className="text-orbit-ink">{formatMoney(selectedInvoice.balance_minor, selectedInvoice.currency)}</strong></p>}<div className="mt-4"><Button loading={busy} disabled={!selectedInvoice || toMinor(paymentAmount, selectedInvoice?.currency) <= 0} icon={<Plus className="h-4 w-4" />} onClick={recordPayment}>Add ledger entry</Button></div></Card>}

      {view === 'profiles' && <StudentProfiles invoices={visibleInvoices} />}

      {view === 'plans' && <div className="space-y-4"><Card><CardHeader title="Create fee plan" description="A plan describes the charge. Invoices are generated separately and are idempotent." /><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Field label="Batch"><select className="ui-input w-full" value={planForm.batch_id} onChange={(event) => setPlanForm({ ...planForm, batch_id: event.target.value })}>{batches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></Field><Field label="Plan name"><input className="ui-input w-full" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} maxLength={100} placeholder="Monthly tuition" /></Field><Field label="Amount"><input className="ui-input w-full" type="number" min="0.01" step={1 / 10 ** currencyDigits(planForm.currency)} value={planForm.amount} onChange={(event) => setPlanForm({ ...planForm, amount: event.target.value })} placeholder="0.00" /></Field><Field label="Currency"><input className="ui-input w-full uppercase" maxLength={3} value={planForm.currency} onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value.toUpperCase() })} /></Field><Field label="Cadence"><select className="ui-input w-full" value={planForm.cadence} onChange={(event) => setPlanForm({ ...planForm, cadence: event.target.value })}><option value="monthly">Monthly</option><option value="term">Term</option><option value="one_time">One-time</option></select></Field></div><div className="mt-3 flex flex-wrap items-end gap-3"><Field label="Suggested due day"><input className="ui-input w-32" type="number" min="1" max="28" value={planForm.due_day} onChange={(event) => setPlanForm({ ...planForm, due_day: event.target.value })} /></Field><Button loading={busy} disabled={!planForm.batch_id || !planForm.name.trim() || toMinor(planForm.amount, planForm.currency) <= 0} icon={<Plus className="h-4 w-4" />} onClick={savePlan}>Save plan</Button></div></Card>
        <Card padding={false}><CardHeader title="Plans and invoice run" description="Choose a period and due date, then generate invoices for currently active enrollments." /><div className="grid gap-3 px-5 pb-4 sm:grid-cols-3"><Field label="Period start"><input className="ui-input w-full" type="date" value={invoicePeriod.start} onChange={(event) => setInvoicePeriod({ ...invoicePeriod, start: event.target.value })} /></Field><Field label="Period end"><input className="ui-input w-full" type="date" value={invoicePeriod.end} onChange={(event) => setInvoicePeriod({ ...invoicePeriod, end: event.target.value })} /></Field><Field label="Due date"><input className="ui-input w-full" type="date" value={invoicePeriod.due} onChange={(event) => setInvoicePeriod({ ...invoicePeriod, due: event.target.value })} /></Field></div>{data.plans.length ? <div className="divide-y divide-orbit-line">{data.plans.map((plan) => <div key={plan.id} className="flex flex-wrap items-center gap-3 px-5 py-4"><div className="min-w-0 flex-1"><p className="font-medium text-orbit-ink">{plan.name} · {formatMoney(plan.amount_minor, plan.currency)}</p><p className="mt-1 text-xs text-orbit-muted">{data.batches.find((batch) => batch.id === plan.batch_id)?.name} · {plan.cadence.replace('_', ' ')} · due day {plan.due_day ?? 'not set'}</p></div><Badge size="sm" variant={plan.active ? 'sage' : 'clay'}>{plan.active ? 'Active' : 'Paused'}</Badge><Button size="sm" variant="secondary" disabled={busy || !plan.active} onClick={() => generateInvoices(plan)}>Generate invoices</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void runAction(async () => { const { error } = await supabase.rpc('save_teacher_fee_plan', { p_plan_id: plan.id, p_batch_id: plan.batch_id, p_name: plan.name, p_amount_minor: plan.amount_minor, p_currency: plan.currency, p_cadence: plan.cadence, p_due_day: plan.due_day, p_active: !plan.active }); if (error) throw error; }, plan.active ? 'Plan paused.' : 'Plan resumed.')}>{plan.active ? 'Pause' : 'Resume'}</Button></div>)}</div> : <EmptyText>No fee plans yet.</EmptyText>}</Card></div>}

      {view === 'rules' && <Card padding={false}><CardHeader title="Fee access rules" description="Rules are off by default. When enabled, overdue balances block new exam starts after the grace period; active attempts can resume." />{data.batches.map((batch) => { const draft = ruleDrafts[batch.id] ?? { enabled: false, grace: '7' }; return <div key={batch.id} className="flex flex-wrap items-center gap-4 border-t border-orbit-line px-5 py-4"><div className="min-w-52 flex-1"><p className="font-medium text-orbit-ink">{batch.name}</p><p className="mt-1 text-xs text-orbit-muted">Only invoices for this batch are considered.</p></div><label className="flex items-center gap-2 text-sm text-orbit-ink"><input type="checkbox" checked={draft.enabled} onChange={(event) => setRuleDrafts((all) => ({ ...all, [batch.id]: { ...draft, enabled: event.target.checked } }))} />Hold new test starts</label><label className="text-sm text-orbit-ink">Grace days<input className="ui-input ml-2 w-20" type="number" min="0" max="90" value={draft.grace} onChange={(event) => setRuleDrafts((all) => ({ ...all, [batch.id]: { ...draft, grace: event.target.value } }))} /></label><Button size="sm" variant="secondary" disabled={busy} onClick={() => saveRule(batch)}>Save</Button></div>; })}</Card>}

      {view === 'methods' && <div className="space-y-4"><Card><CardHeader title="Add payment instructions" description="These are shown to enrolled students in Orbit. No payment provider is connected." /><div className="grid gap-3 sm:grid-cols-2"><Field label="Batch"><select className="ui-input w-full" value={methodForm.batch_id} onChange={(event) => setMethodForm({ ...methodForm, batch_id: event.target.value })}>{batches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></Field><Field label="Label"><input className="ui-input w-full" maxLength={80} value={methodForm.label} onChange={(event) => setMethodForm({ ...methodForm, label: event.target.value })} placeholder="UPI payment" /></Field><Field label="Type"><select className="ui-input w-full" value={methodForm.method_type} onChange={(event) => setMethodForm({ ...methodForm, method_type: event.target.value as PaymentMethod['method_type'] })}><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option><option value="other">Other</option></select></Field><Field label="Instructions"><textarea className="ui-input min-h-20 w-full" maxLength={500} value={methodForm.instructions} onChange={(event) => setMethodForm({ ...methodForm, instructions: event.target.value })} placeholder="Enter payment details students should follow" /></Field></div><div className="mt-3"><Button loading={busy} disabled={!methodForm.batch_id || !methodForm.label.trim() || !methodForm.instructions.trim()} icon={<Plus className="h-4 w-4" />} onClick={saveMethod}>Save instructions</Button></div></Card><Card padding={false}><CardHeader title="Published instructions" />{data.methods.length ? <div className="divide-y divide-orbit-line">{data.methods.map((method) => <div key={method.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><div className="min-w-0 flex-1"><p className="font-medium text-orbit-ink">{method.label} · {data.batches.find((batch) => batch.id === method.batch_id)?.name}</p><p className="mt-1 whitespace-pre-wrap text-sm text-orbit-muted">{method.instructions}</p></div><Badge size="sm" variant={method.enabled ? 'sage' : 'clay'}>{method.enabled ? 'Visible to students' : 'Hidden'}</Badge></div>)}</div> : <EmptyText>No payment instructions saved.</EmptyText>}</Card></div>}

      {view === 'daybook' && <LedgerTable entries={data.ledger} />}

      {view === 'reports' && <div className="space-y-4"><Card padding={false}><CardHeader title="Invoice report" description="Export reflects the active batch filter and search query." action={<Button size="sm" variant="secondary" onClick={downloadReport}>Download CSV</Button>} /><InvoiceTable invoices={visibleInvoices} onRecord={(invoice) => { setSelectedInvoiceId(invoice.id); setView('record'); }} /></Card><Card padding={false}><CardHeader title="Monthly ledger summary" description="Refunds subtract from collected totals; waivers are shown separately in the day book." /><MonthlyLedger entries={data.ledger} /></Card></div>}

      {view === 'messages' && <div className="space-y-4"><Card><CardHeader title="Post an in-app fee message" description="This creates an Orbit notice for enrolled students; it does not send email or external messages." /><label className="mb-3 block text-sm font-medium text-orbit-ink">Message<textarea className="ui-input mt-1.5 min-h-28 w-full" maxLength={2000} value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Share a payment reminder or fee update…" /></label>{batchFilter === 'all' && <p className="mb-3 text-xs text-orbit-clay-ink">Choose one batch in the filter above before posting.</p>}<Button loading={busy} disabled={batchFilter === 'all' || !messageDraft.trim()} icon={<MessageSquareText className="h-4 w-4" />} onClick={postMessage}>Post to selected batch</Button></Card><Card padding={false}><CardHeader title="Recent fee messages" />{data.messages.length ? <div className="divide-y divide-orbit-line">{data.messages.map((message) => <article key={message.id} className="px-5 py-4"><p className="text-xs font-semibold text-orbit-muted">{message.batch_name} · {new Date(message.created_at).toLocaleString('en-IN')}</p><p className="mt-2 whitespace-pre-wrap text-sm text-orbit-ink">{message.body}</p></article>)}</div> : <EmptyText>No in-app messages have been posted.</EmptyText>}</Card></div>}
    </div>
  );
}

function Metric({ label, value, detail, tone = 'pine' }: { label: string; value: number; detail: string; tone?: 'pine' | 'clay' | 'saf' }) {
  return <div className="ui-card p-4"><p className="text-sm text-orbit-muted">{label}</p><p className={`mt-2 font-display text-3xl font-semibold ${tone === 'clay' ? 'text-orbit-clay-ink' : tone === 'saf' ? 'text-orbit-saf-ink' : 'text-orbit-ink'}`}>{value}</p><p className="mt-1 text-xs text-orbit-muted">{detail}</p></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-orbit-ink">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="block max-w-sm text-xs font-semibold tracking-wide text-orbit-muted">Search students, batches, plans<input className="ui-input mt-1.5 w-full normal-case" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Search dues" /></label>;
}

function EmptyText({ children }: { children: ReactNode }) {
  return <div className="px-5 py-8 text-center text-sm text-orbit-muted">{children}</div>;
}

function InvoiceTable({ invoices, onRecord }: { invoices: FeeInvoice[]; onRecord: (invoice: FeeInvoice) => void }) {
  if (!invoices.length) return <div className="ui-card p-8 text-center text-sm text-orbit-muted">No invoices to show.</div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-0 text-left text-sm"><thead className="border-b border-orbit-line bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Batch / plan</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-orbit-line">{invoices.map((invoice) => <tr key={invoice.id}><td className="px-4 py-3 font-medium text-orbit-ink">{invoice.student_name}</td><td className="px-4 py-3 text-orbit-muted">{invoice.batch_name}<span className="block text-xs">{invoice.plan_name}</span></td><td className="px-4 py-3 text-orbit-muted">{new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString('en-IN')}</td><td className="px-4 py-3 text-orbit-ink">{formatMoney(invoice.amount_minor, invoice.currency)}</td><td className="px-4 py-3 text-orbit-muted">{formatMoney(invoice.paid_minor, invoice.currency)}</td><td className="px-4 py-3 font-semibold text-orbit-ink">{formatMoney(invoice.balance_minor, invoice.currency)}</td><td className="px-4 py-3"><Badge size="sm" variant={invoice.status === 'paid' ? 'sage' : invoice.status === 'overdue' ? 'clay' : 'saf'}>{invoice.status}{invoice.status === 'overdue' ? ` · ${invoice.days_overdue}d` : ''}</Badge></td><td className="px-4 py-3">{invoice.balance_minor > 0 ? <button type="button" onClick={() => onRecord(invoice)} className="ui-link inline-flex items-center gap-1 text-xs"><ArrowUpRight className="h-3.5 w-3.5" />Record</button> : <span className="text-xs text-orbit-muted">Settled</span>}</td></tr>)}</tbody></table></div>;
}

function StudentProfiles({ invoices }: { invoices: FeeInvoice[] }) {
  const groups = new Map<string, FeeInvoice[]>();
  invoices.forEach((invoice) => {
    const key = `${invoice.student_id}:${invoice.currency}`;
    groups.set(key, [...(groups.get(key) ?? []), invoice]);
  });
  const rows = [...groups.entries()];
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.length ? rows.map(([key, items]) => { const first = items[0]; const outstanding = items.reduce((sum, invoice) => sum + invoice.balance_minor, 0); return <Card key={key}><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-orbit-ink">{first.student_name}</h2><p className="mt-1 text-xs text-orbit-muted">{first.batch_name} · {first.currency}</p></div><Badge size="sm" variant={outstanding ? 'saf' : 'sage'}>{outstanding ? 'Balance due' : 'Up to date'}</Badge></div><p className="mt-4 text-xs tracking-wide text-orbit-muted">Outstanding</p><p className="mt-1 font-display text-2xl font-semibold text-orbit-ink">{formatMoney(outstanding, first.currency)}</p><p className="mt-3 text-xs text-orbit-muted">{items.length} invoice{items.length === 1 ? '' : 's'} · {items.filter((invoice) => invoice.status === 'overdue').length} overdue</p></Card>; }) : <EmptyText>No student fee profiles yet. Create fee plans and generate invoices first.</EmptyText>}</div>;
}

function LedgerTable({ entries }: { entries: LedgerEntry[] }) {
  return <Card padding={false}><CardHeader title="Day book" description="Append-only payment, refund, and waiver history." />{entries.length ? <div className="overflow-x-auto"><table className="w-full min-w-0 text-left text-sm"><thead className="border-b border-orbit-line bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Student / batch</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Note</th></tr></thead><tbody className="divide-y divide-orbit-line">{entries.map((entry) => <tr key={entry.id}><td className="px-4 py-3 text-orbit-muted">{new Date(entry.recorded_at).toLocaleString('en-IN')}</td><td className="px-4 py-3 text-orbit-ink">{entry.student_name}<span className="block text-xs text-orbit-muted">{entry.batch_name}</span></td><td className="px-4 py-3 capitalize text-orbit-muted">{entry.entry_type}</td><td className="px-4 py-3 font-semibold text-orbit-ink">{formatMoney(entry.amount_minor, entry.currency)}</td><td className="max-w-72 truncate px-4 py-3 text-orbit-muted">{entry.note || '—'}</td></tr>)}</tbody></table></div> : <EmptyText>No ledger entries yet.</EmptyText>}</Card>;
}

function MonthlyLedger({ entries }: { entries: LedgerEntry[] }) {
  const totals = new Map<string, { currency: string; payment: number; refund: number; waiver: number }>();
  entries.forEach((entry) => {
    const month = entry.recorded_at.slice(0, 7);
    const key = `${month}:${entry.currency}`;
    const row = totals.get(key) ?? { currency: entry.currency, payment: 0, refund: 0, waiver: 0 };
    row[entry.entry_type] += entry.amount_minor;
    totals.set(key, row);
  });
  const rows = [...totals.entries()].sort(([a], [b]) => b.localeCompare(a));
  return rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-0 text-left text-sm"><thead className="border-b border-orbit-line bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-4 py-3">Month</th><th className="px-4 py-3">Currency</th><th className="px-4 py-3">Payments</th><th className="px-4 py-3">Refunds</th><th className="px-4 py-3">Waivers</th></tr></thead><tbody className="divide-y divide-orbit-line">{rows.map(([key, row]) => <tr key={key}><td className="px-4 py-3 text-orbit-ink">{key.slice(0, 7)}</td><td className="px-4 py-3 text-orbit-muted">{row.currency}</td><td className="px-4 py-3">{formatMoney(row.payment, row.currency)}</td><td className="px-4 py-3">{formatMoney(row.refund, row.currency)}</td><td className="px-4 py-3">{formatMoney(row.waiver, row.currency)}</td></tr>)}</tbody></table></div> : <EmptyText>No activity to report.</EmptyText>;
}
