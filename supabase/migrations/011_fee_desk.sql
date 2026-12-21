-- Phase 3: fee plans, invoices, claims, an append-only fee ledger, and
-- explicit opt-in access rules. Legacy payment_logs remain untouched.

create table public.fee_plans (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  name text not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  cadence text not null default 'monthly' check (cadence in ('monthly', 'term', 'one_time')),
  due_day smallint check (due_day is null or due_day between 1 and 28),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fee_plans_name_length check (char_length(btrim(name)) between 1 and 100)
);
create table public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  plan_id uuid not null references public.fee_plans(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  due_date date not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  constraint fee_invoices_period_check check (period_end >= period_start),
  unique (plan_id, student_id, period_start)
);
create table public.fee_payment_claims (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices(id) on delete cascade,
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  method_label text,
  reference_text text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  teacher_note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.users(id) on delete set null,
  constraint fee_payment_claims_note_length check (teacher_note is null or char_length(teacher_note) <= 1000),
  constraint fee_payment_claims_reference_length check (reference_text is null or char_length(reference_text) <= 200)
);
create table public.fee_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete restrict,
  invoice_id uuid not null references public.fee_invoices(id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  student_id uuid not null references public.users(id) on delete restrict,
  claim_id uuid unique references public.fee_payment_claims(id) on delete restrict,
  entry_type text not null check (entry_type in ('payment', 'refund', 'waiver')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  note text,
  recorded_by uuid not null references public.users(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  constraint fee_ledger_note_length check (note is null or char_length(note) <= 1000)
);
create or replace function public.prevent_fee_ledger_mutation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Fee ledger entries are append-only';
end;
$$;
create trigger prevent_fee_ledger_mutation
  before update or delete on public.fee_ledger_entries
  for each row execute function public.prevent_fee_ledger_mutation();

create table public.teacher_payment_methods (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  label text not null,
  method_type text not null check (method_type in ('upi', 'bank', 'cash', 'other')),
  instructions text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_payment_methods_label_length check (char_length(btrim(label)) between 1 and 80),
  constraint teacher_payment_methods_instructions_length check (char_length(btrim(instructions)) between 1 and 500)
);

create table public.fee_access_rules (
  batch_id uuid primary key references public.batches(id) on delete cascade,
  teacher_id uuid not null references public.users(id) on delete cascade,
  block_exam_entry boolean not null default false,
  grace_days smallint not null default 7 check (grace_days between 0 and 90),
  updated_at timestamptz not null default now()
);

create table public.teacher_fee_messages (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint teacher_fee_messages_body_length check (char_length(btrim(body)) between 1 and 2000)
);
create or replace function public.get_teacher_fee_desk(p_batch_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id();
  v_data jsonb;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if p_batch_id is not null and not exists (
    select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id
  ) then raise exception 'Batch not found or unauthorized'; end if;

  select pg_catalog.jsonb_build_object(
    'batches', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', b.id, 'name', b.name, 'subject', b.subject) order by b.name)
      from public.batches b where b.teacher_id = v_teacher_id and b.is_active
        and (p_batch_id is null or b.id = p_batch_id)
    ), '[]'::jsonb),
    'plans', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', p.id, 'batch_id', p.batch_id, 'name', p.name, 'amount_minor', p.amount_minor,
        'currency', p.currency, 'cadence', p.cadence, 'due_day', p.due_day, 'active', p.active
      ) order by p.created_at desc)
      from public.fee_plans p where p.teacher_id = v_teacher_id
        and (p_batch_id is null or p.batch_id = p_batch_id)
    ), '[]'::jsonb),
    'invoices', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', rows.id, 'batch_id', rows.batch_id, 'batch_name', rows.batch_name,
        'student_id', rows.student_id, 'student_name', rows.student_name,
        'plan_name', rows.plan_name, 'period_start', rows.period_start, 'period_end', rows.period_end,
        'due_date', rows.due_date, 'amount_minor', rows.amount_minor, 'paid_minor', rows.paid_minor,
        'balance_minor', rows.balance_minor, 'currency', rows.currency,
        'status', rows.status, 'days_overdue', rows.days_overdue
      ) order by rows.due_date, rows.student_name)
      from (
        select i.id, i.batch_id, b.name as batch_name, i.student_id, u.full_name as student_name,
          p.name as plan_name, i.period_start, i.period_end, i.due_date, i.amount_minor, i.currency,
          coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor
            when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)::bigint as paid_minor,
          greatest(i.amount_minor - coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor
            when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0), 0)::bigint as balance_minor,
          case when coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor
            when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0) >= i.amount_minor then 'paid'
            when i.due_date < current_date then 'overdue' else 'due' end as status,
          case when i.due_date < current_date and coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor
            when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0) < i.amount_minor
            then current_date - i.due_date else 0 end as days_overdue
        from public.fee_invoices i
        join public.batches b on b.id = i.batch_id and b.teacher_id = v_teacher_id
        join public.users u on u.id = i.student_id
        join public.fee_plans p on p.id = i.plan_id
        left join public.fee_ledger_entries l on l.invoice_id = i.id
        where i.teacher_id = v_teacher_id and (p_batch_id is null or i.batch_id = p_batch_id)
        group by i.id, b.name, u.full_name, p.name
      ) rows
    ), '[]'::jsonb),
    'claims', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', c.id, 'invoice_id', c.invoice_id, 'batch_id', c.batch_id, 'batch_name', b.name,
        'student_id', c.student_id, 'student_name', u.full_name, 'amount_minor', c.amount_minor,
        'currency', c.currency, 'method_label', c.method_label, 'reference_text', c.reference_text,
        'status', c.status, 'teacher_note', c.teacher_note, 'submitted_at', c.submitted_at
      ) order by c.submitted_at desc)
      from public.fee_payment_claims c
      join public.batches b on b.id = c.batch_id and b.teacher_id = v_teacher_id
      join public.users u on u.id = c.student_id
      where c.teacher_id = v_teacher_id and (p_batch_id is null or c.batch_id = p_batch_id)
    ), '[]'::jsonb),
    'ledger', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', l.id, 'invoice_id', l.invoice_id, 'batch_id', l.batch_id, 'batch_name', b.name,
        'student_id', l.student_id, 'student_name', u.full_name, 'entry_type', l.entry_type,
        'amount_minor', l.amount_minor, 'currency', l.currency, 'note', l.note, 'recorded_at', l.recorded_at
      ) order by l.recorded_at desc)
      from public.fee_ledger_entries l
      join public.batches b on b.id = l.batch_id and b.teacher_id = v_teacher_id
      join public.users u on u.id = l.student_id
      where l.teacher_id = v_teacher_id and (p_batch_id is null or l.batch_id = p_batch_id)
    ), '[]'::jsonb),
    'methods', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'batch_id', m.batch_id, 'label', m.label, 'method_type', m.method_type,
        'instructions', m.instructions, 'enabled', m.enabled
      ) order by m.created_at desc)
      from public.teacher_payment_methods m
      join public.batches b on b.id = m.batch_id and b.teacher_id = v_teacher_id
      where m.teacher_id = v_teacher_id and (p_batch_id is null or m.batch_id = p_batch_id)
    ), '[]'::jsonb),
    'rules', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'batch_id', r.batch_id, 'block_exam_entry', r.block_exam_entry, 'grace_days', r.grace_days
      ))
      from public.fee_access_rules r
      join public.batches b on b.id = r.batch_id and b.teacher_id = v_teacher_id
      where p_batch_id is null or r.batch_id = p_batch_id
    ), '[]'::jsonb),
    'messages', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'batch_id', m.batch_id, 'batch_name', b.name, 'body', m.body, 'created_at', m.created_at
      ) order by m.created_at desc)
      from public.teacher_fee_messages m
      join public.batches b on b.id = m.batch_id and b.teacher_id = v_teacher_id
      where p_batch_id is null or m.batch_id = p_batch_id
    ), '[]'::jsonb)
  ) into v_data;
  return v_data;
end;
$$;

create or replace function public.save_teacher_fee_plan(
  p_plan_id uuid,
  p_batch_id uuid,
  p_name text,
  p_amount_minor bigint,
  p_currency text,
  p_cadence text,
  p_due_day smallint,
  p_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_id uuid;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id) then raise exception 'Batch not found or unauthorized'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 100 then raise exception 'Plan name must be 1-100 characters'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 100000000000 then raise exception 'Invalid fee amount'; end if;
  if p_currency !~ '^[A-Z]{3}$' or p_cadence not in ('monthly', 'term', 'one_time') then raise exception 'Invalid currency or cadence'; end if;
  if p_due_day is not null and p_due_day not between 1 and 28 then raise exception 'Due day must be between 1 and 28'; end if;
  if p_plan_id is null then
    insert into public.fee_plans (teacher_id, batch_id, name, amount_minor, currency, cadence, due_day, active)
    values (v_teacher_id, p_batch_id, btrim(p_name), p_amount_minor, p_currency, p_cadence, p_due_day, coalesce(p_active, true))
    returning id into v_id;
  else
    update public.fee_plans set name = btrim(p_name), amount_minor = p_amount_minor,
      currency = p_currency, cadence = p_cadence, due_day = p_due_day,
      active = coalesce(p_active, true), updated_at = now()
    where id = p_plan_id and teacher_id = v_teacher_id and batch_id = p_batch_id
    returning id into v_id;
    if v_id is null then raise exception 'Fee plan not found or unauthorized'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.generate_teacher_fee_invoices(
  p_plan_id uuid,
  p_period_start date,
  p_period_end date,
  p_due_date date
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_plan public.fee_plans%rowtype; v_count integer;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if p_period_start is null or p_period_end is null or p_due_date is null
     or p_period_end < p_period_start or p_period_end > p_period_start + 370 then raise exception 'Invalid invoice period'; end if;
  select * into v_plan from public.fee_plans where id = p_plan_id and teacher_id = v_teacher_id and active;
  if v_plan.id is null then raise exception 'Active fee plan not found'; end if;
  insert into public.fee_invoices (teacher_id, batch_id, student_id, plan_id, period_start, period_end, due_date, amount_minor, currency)
  select v_teacher_id, v_plan.batch_id, be.student_id, v_plan.id, p_period_start, p_period_end, p_due_date, v_plan.amount_minor, v_plan.currency
  from public.batch_enrollments be
  where be.batch_id = v_plan.batch_id and be.is_active
  on conflict (plan_id, student_id, period_start) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.record_teacher_fee_entry(
  p_invoice_id uuid,
  p_entry_type text,
  p_amount_minor bigint,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id();
  v_invoice public.fee_invoices%rowtype;
  v_paid bigint;
  v_id uuid;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if p_entry_type not in ('payment', 'refund', 'waiver') or p_amount_minor is null or p_amount_minor <= 0 then raise exception 'Invalid ledger entry'; end if;
  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'Note is too long'; end if;
  select * into v_invoice from public.fee_invoices where id = p_invoice_id and teacher_id = v_teacher_id for update;
  if v_invoice.id is null then raise exception 'Invoice not found or unauthorized'; end if;
  select coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)::bigint
    into v_paid from public.fee_ledger_entries l where l.invoice_id = p_invoice_id;
  if p_entry_type in ('payment', 'waiver') and p_amount_minor > greatest(v_invoice.amount_minor - v_paid, 0) then raise exception 'Entry exceeds the remaining balance'; end if;
  if p_entry_type = 'refund' and p_amount_minor > greatest(v_paid, 0) then raise exception 'Refund exceeds the amount paid'; end if;
  insert into public.fee_ledger_entries (teacher_id, invoice_id, batch_id, student_id, entry_type, amount_minor, currency, note, recorded_by)
  values (v_teacher_id, v_invoice.id, v_invoice.batch_id, v_invoice.student_id, p_entry_type, p_amount_minor, v_invoice.currency, nullif(btrim(coalesce(p_note, '')), ''), v_teacher_id)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.decide_teacher_fee_claim(
  p_claim_id uuid,
  p_decision text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := app.current_user_id();
  v_claim public.fee_payment_claims%rowtype;
  v_paid bigint;
  v_state text;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if p_decision not in ('confirmed', 'rejected') then raise exception 'Invalid claim decision'; end if;
  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'Note is too long'; end if;
  select * into v_claim from public.fee_payment_claims where id = p_claim_id and teacher_id = v_teacher_id for update;
  if v_claim.id is null then raise exception 'Payment claim not found or unauthorized'; end if;
  if v_claim.status <> 'pending' then return v_claim.status; end if;

  if p_decision = 'confirmed' then
    perform 1 from public.fee_invoices where id = v_claim.invoice_id for update;
    select coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)::bigint
      into v_paid from public.fee_ledger_entries l where l.invoice_id = v_claim.invoice_id;
    if v_claim.amount_minor > greatest((select i.amount_minor from public.fee_invoices i where i.id = v_claim.invoice_id) - v_paid, 0) then
      raise exception 'Claim exceeds the remaining invoice balance';
    end if;
    insert into public.fee_ledger_entries (teacher_id, invoice_id, batch_id, student_id, claim_id, entry_type, amount_minor, currency, note, recorded_by)
    values (v_teacher_id, v_claim.invoice_id, v_claim.batch_id, v_claim.student_id, v_claim.id, 'payment', v_claim.amount_minor, v_claim.currency, 'Confirmed student payment claim', v_teacher_id);
  end if;
  update public.fee_payment_claims set status = p_decision, teacher_note = nullif(btrim(coalesce(p_note, '')), ''),
    reviewed_at = now(), reviewed_by = v_teacher_id where id = v_claim.id returning status into v_state;
  return v_state;
end;
$$;

create or replace function public.save_teacher_payment_method(
  p_method_id uuid,
  p_batch_id uuid,
  p_label text,
  p_method_type text,
  p_instructions text,
  p_enabled boolean
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_id uuid;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id) then raise exception 'Batch not found or unauthorized'; end if;
  if p_method_type not in ('upi', 'bank', 'cash', 'other') then raise exception 'Invalid payment method'; end if;
  if char_length(btrim(coalesce(p_label, ''))) not between 1 and 80 or char_length(btrim(coalesce(p_instructions, ''))) not between 1 and 500 then
    raise exception 'Payment method label or instructions are invalid';
  end if;
  if p_method_id is null then
    insert into public.teacher_payment_methods (teacher_id, batch_id, label, method_type, instructions, enabled)
    values (v_teacher_id, p_batch_id, btrim(p_label), p_method_type, btrim(p_instructions), coalesce(p_enabled, true)) returning id into v_id;
  else
    update public.teacher_payment_methods set label = btrim(p_label), method_type = p_method_type,
      instructions = btrim(p_instructions), enabled = coalesce(p_enabled, true), updated_at = now()
    where id = p_method_id and teacher_id = v_teacher_id and batch_id = p_batch_id returning id into v_id;
    if v_id is null then raise exception 'Payment method not found or unauthorized'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.save_teacher_fee_access_rule(p_batch_id uuid, p_block_exam_entry boolean, p_grace_days smallint)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id) then raise exception 'Batch not found or unauthorized'; end if;
  if p_grace_days not between 0 and 90 then raise exception 'Grace period must be between 0 and 90 days'; end if;
  insert into public.fee_access_rules (batch_id, teacher_id, block_exam_entry, grace_days)
  values (p_batch_id, v_teacher_id, coalesce(p_block_exam_entry, false), p_grace_days)
  on conflict (batch_id) do update set block_exam_entry = excluded.block_exam_entry, grace_days = excluded.grace_days, updated_at = now();
end;
$$;

create or replace function public.post_teacher_fee_message(p_batch_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_teacher_id uuid := app.current_user_id(); v_id uuid;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then raise exception 'Teachers only'; end if;
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.teacher_id = v_teacher_id and b.is_active) then raise exception 'Active batch not found or unauthorized'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then raise exception 'Message must be 1-2,000 characters'; end if;
  insert into public.teacher_fee_messages (teacher_id, batch_id, body) values (v_teacher_id, p_batch_id, btrim(p_body)) returning id into v_id;
  return v_id;
end;
$$;

-- The student fee surface reads only the signed-in student's own invoices and
-- enabled instructions. Students cannot write ledger entries or confirm claims.
create or replace function public.get_student_fee_desk()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_student_id uuid := app.current_user_id(); v_data jsonb;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  select pg_catalog.jsonb_build_object(
    'invoices', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', rows.id, 'batch_id', rows.batch_id, 'batch_name', rows.batch_name,
        'plan_name', rows.plan_name, 'period_start', rows.period_start, 'period_end', rows.period_end,
        'due_date', rows.due_date, 'amount_minor', rows.amount_minor, 'paid_minor', rows.paid_minor,
        'balance_minor', rows.balance_minor, 'currency', rows.currency, 'status', rows.status
      ) order by rows.due_date desc)
      from (
        select i.id, i.batch_id, b.name as batch_name, p.name as plan_name, i.period_start, i.period_end,
          i.due_date, i.amount_minor, i.currency,
          coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)::bigint as paid_minor,
          greatest(i.amount_minor - coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0), 0)::bigint as balance_minor,
          case when coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0) >= i.amount_minor then 'paid'
            when i.due_date < current_date then 'overdue' else 'due' end as status
        from public.fee_invoices i
        join public.batch_enrollments be on be.batch_id = i.batch_id and be.student_id = v_student_id and be.is_active
        join public.batches b on b.id = i.batch_id and b.is_active
        join public.fee_plans p on p.id = i.plan_id
        left join public.fee_ledger_entries l on l.invoice_id = i.id
        where i.student_id = v_student_id
        group by i.id, b.name, p.name
      ) rows
    ), '[]'::jsonb),
    'methods', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('batch_id', m.batch_id, 'label', m.label, 'method_type', m.method_type, 'instructions', m.instructions))
      from public.teacher_payment_methods m
      where m.enabled and exists (
        select 1 from public.batch_enrollments be where be.batch_id = m.batch_id and be.student_id = v_student_id and be.is_active
      )
    ), '[]'::jsonb),
    'claims', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', c.id, 'invoice_id', c.invoice_id, 'batch_id', c.batch_id,
        'amount_minor', c.amount_minor, 'currency', c.currency, 'method_label', c.method_label,
        'status', c.status, 'teacher_note', c.teacher_note, 'submitted_at', c.submitted_at
      ) order by c.submitted_at desc)
      from public.fee_payment_claims c where c.student_id = v_student_id
    ), '[]'::jsonb),
    'rules', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'batch_id', r.batch_id, 'batch_name', b.name,
        'block_exam_entry', r.block_exam_entry, 'grace_days', r.grace_days
      ))
      from public.fee_access_rules r
      join public.batches b on b.id = r.batch_id
      join public.batch_enrollments be on be.batch_id = r.batch_id and be.student_id = v_student_id and be.is_active
      where r.block_exam_entry
    ), '[]'::jsonb),
    'messages', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('batch_id', m.batch_id, 'body', m.body, 'created_at', m.created_at) order by m.created_at desc)
      from public.teacher_fee_messages m
      join public.batch_enrollments be on be.batch_id = m.batch_id and be.student_id = v_student_id and be.is_active
    ), '[]'::jsonb)
  ) into v_data;
  return v_data;
end;
$$;

create or replace function public.submit_fee_claim(
  p_invoice_id uuid,
  p_amount_minor bigint,
  p_method_label text,
  p_reference_text text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student_id uuid := app.current_user_id();
  v_invoice public.fee_invoices%rowtype;
  v_paid bigint;
  v_id uuid;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'Claim amount must be greater than zero'; end if;
  if char_length(coalesce(p_method_label, '')) > 80 or char_length(coalesce(p_reference_text, '')) > 200 then raise exception 'Claim details are too long'; end if;
  select i.* into v_invoice from public.fee_invoices i
  join public.batch_enrollments be on be.batch_id = i.batch_id and be.student_id = v_student_id and be.is_active
  where i.id = p_invoice_id and i.student_id = v_student_id for update of i;
  if v_invoice.id is null then raise exception 'Invoice not found or unavailable'; end if;
  select coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)::bigint
    into v_paid from public.fee_ledger_entries l where l.invoice_id = p_invoice_id;
  if p_amount_minor > greatest(v_invoice.amount_minor - v_paid, 0) then raise exception 'Claim exceeds the remaining balance'; end if;
  insert into public.fee_payment_claims (invoice_id, teacher_id, batch_id, student_id, amount_minor, currency, method_label, reference_text)
  values (v_invoice.id, v_invoice.teacher_id, v_invoice.batch_id, v_student_id, p_amount_minor, v_invoice.currency,
    nullif(btrim(coalesce(p_method_label, '')), ''), nullif(btrim(coalesce(p_reference_text, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- Enforce explicitly enabled fee holds at the authoritative exam-start boundary.
create or replace function public.start_exam(p_exam_id uuid)
returns table (submission_id uuid, server_end_time timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student_id uuid := app.current_user_id();
  v_exam public.exams%rowtype;
  v_sub public.exam_submissions%rowtype;
  v_calculated_end timestamptz;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then raise exception 'Students only'; end if;
  select * into v_sub from public.exam_submissions where exam_id = p_exam_id and student_id = v_student_id for update;
  if v_sub.id is not null then return query select v_sub.id, v_sub.server_end_time; return; end if;
  select * into v_exam from public.exams e
  where e.id = p_exam_id and e.is_published and e.status in ('scheduled', 'active')
    and (e.scheduled_at is null or e.scheduled_at <= now())
    and (e.instant_expires_at is null or e.instant_expires_at > now())
    and (e.ends_at is null or now() <= e.ends_at)
  for update;
  if v_exam.id is null then raise exception 'Exam not found or not available'; end if;
  if not exists (
    select 1 from public.batch_enrollments be
    where be.student_id = v_student_id and be.is_active
      and (be.batch_id = v_exam.batch_id or be.batch_id = any(coalesce(v_exam.batch_ids, '{}'::uuid[])))
  ) then raise exception 'Student is not enrolled in this exam'; end if;
  if exists (
    select 1 from public.fee_invoices i
    join public.fee_access_rules r on r.batch_id = i.batch_id and r.teacher_id = i.teacher_id and r.block_exam_entry
    left join public.fee_ledger_entries l on l.invoice_id = i.id
    where i.student_id = v_student_id
      and (i.batch_id = v_exam.batch_id or i.batch_id = any(coalesce(v_exam.batch_ids, '{}'::uuid[])))
      and i.due_date + r.grace_days < current_date
    group by i.id, i.amount_minor
    having i.amount_minor > coalesce(sum(case when l.entry_type in ('payment', 'waiver') then l.amount_minor when l.entry_type = 'refund' then -l.amount_minor else 0 end), 0)
  ) then raise exception 'Overdue fee balance must be resolved before starting this test'; end if;

  v_calculated_end := now() + (v_exam.duration_minutes || ' minutes')::interval;
  insert into public.exam_submissions (exam_id, student_id, started_at, server_end_time, total_score)
  values (p_exam_id, v_student_id, now(), v_calculated_end, 0)
  on conflict (exam_id, student_id) do nothing returning * into v_sub;
  if v_sub.id is null then
    select * into v_sub from public.exam_submissions where exam_id = p_exam_id and student_id = v_student_id;
  end if;
  return query select v_sub.id, v_sub.server_end_time;
end;
$$;




