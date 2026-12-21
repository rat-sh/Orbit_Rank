begin;
select plan(12);
set local role postgres;

insert into public.users (id, clerk_user_id, full_name, role, email) values
  ('00000000-0000-0000-0000-000000000601'::uuid, 'user_fixture_00000000000000000000000000000601', 'X6 Teacher', 'teacher', 'x6-teacher@example.test'),
  ('00000000-0000-0000-0000-000000000602'::uuid, 'user_fixture_00000000000000000000000000000602', 'X6 Student', 'student', 'x6-student@example.test')
on conflict (id) do nothing;
insert into public.batches (id, teacher_id, name, join_code)
values ('00000000-0000-0000-0000-000000000610', '00000000-0000-0000-0000-000000000601', 'X6 fee batch', 'X6FEES')
on conflict (id) do nothing;
insert into public.batch_enrollments (id, batch_id, student_id, is_active)
values ('00000000-0000-0000-0000-000000000620', '00000000-0000-0000-0000-000000000610', '00000000-0000-0000-0000-000000000602', true)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000601', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000601","role":"authenticated"}', false);
set local role authenticated;

select ok(public.save_teacher_fee_plan(
  null, '00000000-0000-0000-0000-000000000610'::uuid, 'Monthly tuition', 50000, 'INR', 'monthly', 5, true
) is not null, 'teacher creates a fee plan for an owned batch');
select is(public.generate_teacher_fee_invoices(
  (select id from public.fee_plans where batch_id = '00000000-0000-0000-0000-000000000610'::uuid),
  current_date, current_date + 30, current_date + 1
), 1, 'invoice generation creates one real invoice for the active student');

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000602', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000602","role":"authenticated"}', false);
select is((public.get_student_fee_desk()->'invoices'->0->>'amount_minor')::bigint, 50000::bigint,
  'student fee RPC exposes only the enrolled student invoice amount');
select ok(public.submit_fee_claim(
  (select id from public.fee_invoices where student_id = '00000000-0000-0000-0000-000000000602'::uuid),
  25000, 'UPI', 'X6 test reference'
) is not null, 'student submits a partial payment claim for their invoice');
select throws_ok(
  $$select * from public.fee_ledger_entries$$,
  '42501'::char(5), null::text,
  'students cannot directly read the payment ledger'
);
select throws_ok(
  $$select public.record_teacher_fee_entry('00000000-0000-0000-0000-000000000000'::uuid, 'payment', 1, null)$$,
  'P0001'::char(5), 'Teachers only'::text,
  'students cannot create teacher ledger entries'
);
select throws_ok(
  $$select public.save_teacher_fee_plan(null, '00000000-0000-0000-0000-000000000610'::uuid, 'Nope', 1000, 'INR', 'monthly', 5, true)$$,
  'P0001'::char(5), 'Teachers only'::text,
  'students cannot create or change fee plans'
);

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000601', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000601","role":"authenticated"}', false);
select is(public.decide_teacher_fee_claim(
  (select id from public.fee_payment_claims where student_id = '00000000-0000-0000-0000-000000000602'::uuid),
  'confirmed', null
), 'confirmed'::text, 'teacher confirmation posts a payment to the ledger');
select throws_ok(
  $$select public.record_teacher_fee_entry((select id from public.fee_invoices where student_id = '00000000-0000-0000-0000-000000000602'::uuid), 'payment', 25001, null)$$,
  'P0001'::char(5), 'Entry exceeds the remaining balance'::text,
  'teacher cannot post an entry greater than the remaining balance'
);

select set_config('request.jwt.claim.sub', 'user_fixture_00000000000000000000000000000602', false);
select set_config('request.jwt.claims', '{"sub":"user_fixture_00000000000000000000000000000602","role":"authenticated"}', false);
select is((public.get_student_fee_desk()->'invoices'->0->>'paid_minor')::bigint, 25000::bigint,
  'student view reflects the confirmed amount paid');
select is((public.get_student_fee_desk()->'invoices'->0->>'balance_minor')::bigint, 25000::bigint,
  'student view calculates the outstanding balance from ledger entries');

set local role postgres;
select throws_ok(
  $$update public.fee_ledger_entries set note = 'rewritten' where invoice_id = (select id from public.fee_invoices where student_id = '00000000-0000-0000-0000-000000000602'::uuid)$$,
  'P0001'::char(5), 'Fee ledger entries are append-only'::text,
  'even trusted database execution cannot rewrite a ledger entry'
);
select * from finish();
rollback;
