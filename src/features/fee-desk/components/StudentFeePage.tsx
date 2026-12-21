'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Clock3, WalletCards } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/shared/services/supabase-client';
import { useStudent } from '@/contexts/StudentContext';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { PageHeader } from '@/shared/components/layouts/PageHeader';
import { Spinner } from '@/shared/components/ui/Spinner';

type Invoice = { id: string; batch_id: string; batch_name: string; plan_name: string; period_start: string; period_end: string; due_date: string; amount_minor: number; paid_minor: number; balance_minor: number; currency: string; status: 'paid' | 'due' | 'overdue' };
type PaymentMethod = { batch_id: string; label: string; method_type: string; instructions: string };
type Claim = { id: string; invoice_id: string; batch_id: string; amount_minor: number; currency: string; method_label: string | null; status: 'pending' | 'confirmed' | 'rejected'; teacher_note: string | null; submitted_at: string };
type FeeRule = { batch_id: string; batch_name: string; block_exam_entry: boolean; grace_days: number };
type FeeMessage = { batch_id: string; body: string; created_at: string };
type StudentFeeDesk = { invoices: Invoice[]; methods: PaymentMethod[]; claims: Claim[]; rules: FeeRule[]; messages: FeeMessage[] };

const emptyData: StudentFeeDesk = { invoices: [], methods: [], claims: [], rules: [], messages: [] };
const digits = (currency: string) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const formatMoney = (minor: number, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minor / 10 ** digits(currency));

export function StudentFeePage() {
  const { student } = useStudent();
  const [data, setData] = useState<StudentFeeDesk>(emptyData);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  const [reference, setReference] = useState('');

  const reload = useCallback(async () => {
    if (!student) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const { data: result, error } = await supabase.rpc('get_student_fee_desk');
      if (error) throw error;
      const next = (result as StudentFeeDesk | null) ?? emptyData;
      setData(next);
      const firstDue = next.invoices.find((invoice) => invoice.balance_minor > 0);
      if (!invoiceId && firstDue) {
        setInvoiceId(firstDue.id);
        setAmount(String((firstDue.balance_minor / 10 ** digits(firstDue.currency)).toFixed(digits(firstDue.currency))));
        setMethod(next.methods.find((item) => item.batch_id === firstDue.batch_id)?.label ?? '');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load fees.');
    } finally {
      setLoading(false);
    }
  }, [student, invoiceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  const selectedInvoice = data.invoices.find((invoice) => invoice.id === invoiceId) ?? null;
  const scale = selectedInvoice ? 10 ** digits(selectedInvoice.currency) : 100;
  const amountMinor = Math.round(Number(amount) * scale);
  const matchingMethods = selectedInvoice ? data.methods.filter((item) => item.batch_id === selectedInvoice.batch_id) : [];
  const pendingInvoiceIds = new Set(data.claims.filter((claim) => claim.status === 'pending').map((claim) => claim.invoice_id));
  const activeHolds = data.rules.filter((rule) => rule.block_exam_entry && data.invoices.some((invoice) => invoice.batch_id === rule.batch_id && invoice.status === 'overdue' && invoice.balance_minor > 0 && (Date.parse(`${invoice.due_date}T00:00:00`) + rule.grace_days * 86400000) < Date.now()));

  const submitClaim = async () => {
    if (!selectedInvoice || amountMinor <= 0 || amountMinor > selectedInvoice.balance_minor) return;
    setBusy(true);
    setErrorMessage('');
    try {
      const { error } = await supabase.rpc('submit_fee_claim', {
        p_invoice_id: selectedInvoice.id,
        p_amount_minor: amountMinor,
        p_method_label: method.trim(),
        p_reference_text: reference.trim() || null,
      });
      if (error) throw error;
      toast.success('Payment claim sent to your teacher for review.');
      setReference('');
      await reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not submit payment claim.';
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data.invoices.length) return <div className="grid min-h-72 place-items-center"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-5">
      <PageHeader title="Fees" description="View your invoices and submit a payment claim for teacher review." />
      {errorMessage && <div role="alert" className="rounded-lg border border-orbit-clay/30 bg-orbit-clay/10 p-3 text-sm text-orbit-clay-ink">{errorMessage}<p className="mt-1 text-xs">The Fee Desk migration must be applied before this page is available.</p></div>}
      {activeHolds.map((rule) => <div key={rule.batch_id} className="flex items-start gap-3 rounded-xl border border-orbit-clay/30 bg-orbit-clay/10 p-4 text-sm text-orbit-clay-ink"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">New tests are on hold for {rule.batch_name}</p><p className="mt-1">There is an overdue invoice beyond the {rule.grace_days}-day grace period. Contact your teacher or submit a claim if you have paid already.</p></div></div>)}

      <div className="grid gap-3 sm:grid-cols-3"><div className="ui-card p-4"><p className="text-sm text-orbit-muted">Invoices</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{data.invoices.length}</p></div><div className="ui-card p-4"><p className="text-sm text-orbit-muted">Invoices with balance</p><p className="mt-2 font-display text-2xl font-semibold text-orbit-ink">{data.invoices.filter((invoice) => invoice.balance_minor > 0).length}</p></div><div className="ui-card p-4"><p className="text-sm text-orbit-muted">Pending review</p><p className="mt-2 font-display text-3xl font-semibold text-orbit-ink">{data.claims.filter((claim) => claim.status === 'pending').length}</p></div></div>

      <Card padding={false}>
        <CardHeader title="Invoices" description="Balances reflect recorded payments, refunds, and waivers." />
        {data.invoices.length ? <div className="overflow-x-auto"><table className="w-full min-w-0 text-left text-sm"><thead className="border-b border-orbit-line bg-orbit-bg text-xs tracking-wide text-orbit-muted"><tr><th className="px-4 py-3">Batch / plan</th><th className="px-4 py-3">Period</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-orbit-line">{data.invoices.map((invoice) => <tr key={invoice.id}><td className="px-4 py-3 font-medium text-orbit-ink">{invoice.batch_name}<span className="block text-xs font-normal text-orbit-muted">{invoice.plan_name}</span></td><td className="px-4 py-3 text-orbit-muted">{new Date(`${invoice.period_start}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td><td className="px-4 py-3 text-orbit-muted">{new Date(`${invoice.due_date}T00:00:00`).toLocaleDateString('en-IN')}</td><td className="px-4 py-3">{formatMoney(invoice.amount_minor, invoice.currency)}</td><td className="px-4 py-3 font-semibold">{formatMoney(invoice.balance_minor, invoice.currency)}</td><td className="px-4 py-3"><Badge size="sm" variant={invoice.status === 'paid' ? 'sage' : invoice.status === 'overdue' ? 'clay' : 'saf'}>{invoice.status}</Badge></td></tr>)}</tbody></table></div> : <div className="px-5 py-10 text-center"><WalletCards className="mx-auto h-8 w-8 text-orbit-muted" /><p className="mt-3 text-sm text-orbit-muted">No invoices have been issued to your enrolled batches yet.</p></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Submit a payment claim" description="Claims do not mark an invoice paid until your teacher confirms them." />
          <div className="space-y-3">
            <label className="block text-sm font-medium text-orbit-ink">Invoice<select className="ui-input mt-1.5 w-full" value={invoiceId} onChange={(event) => { const invoice = data.invoices.find((item) => item.id === event.target.value); setInvoiceId(event.target.value); setAmount(invoice ? String((invoice.balance_minor / 10 ** digits(invoice.currency)).toFixed(digits(invoice.currency))) : ''); setMethod(data.methods.find((item) => item.batch_id === invoice?.batch_id)?.label ?? ''); }}><option value="">Choose an open invoice</option>{data.invoices.filter((invoice) => invoice.balance_minor > 0).map((invoice) => <option value={invoice.id} key={invoice.id}>{invoice.batch_name} · {invoice.plan_name} · {formatMoney(invoice.balance_minor, invoice.currency)} due</option>)}</select></label>
            {selectedInvoice && <><p className="text-xs text-orbit-muted">Remaining balance: {formatMoney(selectedInvoice.balance_minor, selectedInvoice.currency)}</p><label className="block text-sm font-medium text-orbit-ink">Amount paid<input className="ui-input mt-1.5 w-full" type="number" min={1 / scale} max={selectedInvoice.balance_minor / scale} step={1 / scale} value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label className="block text-sm font-medium text-orbit-ink">Payment method<select className="ui-input mt-1.5 w-full" value={method} onChange={(event) => setMethod(event.target.value)}><option value="">Select a method</option>{matchingMethods.map((item) => <option value={item.label} key={item.label}>{item.label} · {item.method_type}</option>)}</select></label><label className="block text-sm font-medium text-orbit-ink">Reference (optional)<input className="ui-input mt-1.5 w-full" maxLength={200} value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Transaction reference" /></label><Button loading={busy} disabled={!method || amountMinor <= 0 || amountMinor > selectedInvoice.balance_minor || pendingInvoiceIds.has(selectedInvoice.id)} onClick={() => void submitClaim()}>{pendingInvoiceIds.has(selectedInvoice.id) ? 'Claim pending review' : 'Send payment claim'}</Button></>}
          </div>
        </Card>

        <Card padding={false}><CardHeader title="Payment instructions" description="Follow the teacher’s instructions, then send a claim for review." />{data.methods.length ? <div className="divide-y divide-orbit-line">{data.methods.map((item, index) => <article key={`${item.batch_id}:${item.label}:${index}`} className="px-5 py-4"><p className="text-xs font-semibold tracking-wide text-orbit-muted">{item.label} · {item.method_type}</p><p className="mt-2 whitespace-pre-wrap text-sm text-orbit-ink">{item.instructions}</p></article>)}</div> : <div className="px-5 py-8 text-sm text-orbit-muted">Your teacher has not added payment instructions yet.</div>}</Card>
      </div>

      <Card padding={false}><CardHeader title="Claim history" description="A claim is not a receipt; wait for teacher confirmation." />{data.claims.length ? <div className="divide-y divide-orbit-line">{data.claims.map((claim) => <div key={claim.id} className="flex flex-wrap items-center gap-3 px-5 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium text-orbit-ink">{formatMoney(claim.amount_minor, claim.currency)} · {claim.method_label || 'Payment claim'}</p><p className="mt-1 text-xs text-orbit-muted">Sent {new Date(claim.submitted_at).toLocaleDateString('en-IN')}{claim.teacher_note ? ` · Teacher: ${claim.teacher_note}` : ''}</p></div><Badge size="sm" variant={claim.status === 'confirmed' ? 'sage' : claim.status === 'pending' ? 'saf' : 'clay'}>{claim.status}</Badge></div>)}</div> : <div className="px-5 py-8 text-sm text-orbit-muted">No claims submitted.</div>}</Card>

      {data.messages.length > 0 && <Card padding={false}><CardHeader title="Fee updates from your teacher" />{data.messages.map((message, index) => <article key={`${message.batch_id}:${message.created_at}:${index}`} className="border-t border-orbit-line px-5 py-4"><p className="flex items-center gap-2 text-xs text-orbit-muted"><Clock3 className="h-3.5 w-3.5" />{new Date(message.created_at).toLocaleString('en-IN')}</p><p className="mt-2 whitespace-pre-wrap text-sm text-orbit-ink">{message.body}</p></article>)}</Card>}
      {loading && <p className="flex items-center gap-2 text-sm text-orbit-muted"><Spinner size="sm" />Refreshing…</p>}
    </div>
  );
}
