-- Core teaching batches plus active join, student-record, and import workflow
-- storage. RLS, grants, and supporting indexes are centralized separately.

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  subject text,
  board text check (board in ('cbse', 'icse', 'jee', 'neet', 'state', 'aptitude')),
  join_code text not null,
  is_active boolean not null default true,
  academic_year text,
  created_at timestamptz not null default now()
);

create table public.batch_enrollments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  is_active boolean not null default true,
  constraint batch_enrollments_unique_student unique (batch_id, student_id)
);

create table public.batch_join_requests (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.users(id) on delete set null,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500)
);

create table public.batch_join_request_attempts (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create table public.teacher_student_notes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_student_notes_unique_scope unique (teacher_id, batch_id, student_id),
  constraint teacher_student_notes_note_length check (char_length(note) <= 4000)
);

create or replace function public.touch_teacher_student_note_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

create trigger touch_teacher_student_note_updated_at
  before update on public.teacher_student_notes
  for each row execute function public.touch_teacher_student_note_updated_at();

create table public.student_device_approvals (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  device_key_hash text not null,
  display_label text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'revoked')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.users(id) on delete set null,
  rejection_reason text,
  constraint student_device_approvals_display_label_length
    check (char_length(display_label) between 1 and 80),
  constraint student_device_approvals_hash_length
    check (char_length(device_key_hash) = 64)
);

create table public.student_import_jobs (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  status text not null default 'preview'
    check (status in ('preview', 'inviting', 'completed', 'partial')),
  row_count integer not null default 0,
  invited_count integer not null default 0,
  failed_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_import_rows (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.student_import_jobs(id) on delete cascade,
  row_number integer not null,
  full_name text not null,
  email text not null,
  email_normalized text not null,
  roll_number text,
  state text not null default 'ready'
    check (state in ('ready', 'invalid', 'duplicate', 'invited', 'accepted', 'failed')),
  issues text[] not null default '{}',
  clerk_invitation_id text,
  error_message text,
  student_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function public.request_batch_join_by_code(p_join_code text)
returns table (
  out_request_id uuid,
  out_batch_id uuid,
  out_batch_name text,
  out_teacher_name text,
  out_status text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_student_id uuid := app.current_user_id();
  v_join_code text := pg_catalog.upper(pg_catalog.btrim(coalesce(p_join_code, '')));
  v_batch public.batches%rowtype;
  v_existing_active boolean;
  v_existing_request public.batch_join_requests%rowtype;
  v_teacher_name text;
  v_attempt_count integer;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then
    raise exception 'Students only';
  end if;
  if pg_catalog.char_length(v_join_code) < 3 or pg_catalog.char_length(v_join_code) > 32 then
    return query select null::uuid, null::uuid, null::text, null::text, 'invalid_code'::text;
    return;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_student_id::text, 0));
  delete from public.batch_join_request_attempts
  where student_id = v_student_id and attempted_at < pg_catalog.now() - interval '1 day';
  insert into public.batch_join_request_attempts (student_id) values (v_student_id);
  select pg_catalog.count(*)::integer into v_attempt_count
  from public.batch_join_request_attempts
  where student_id = v_student_id and attempted_at >= pg_catalog.now() - interval '15 minutes';
  if v_attempt_count > 10 then
    return query select null::uuid, null::uuid, null::text, null::text, 'rate_limited'::text;
    return;
  end if;

  select b.* into v_batch
  from public.batches as b
  where pg_catalog.upper(pg_catalog.btrim(b.join_code)) = v_join_code
    and b.is_active
  limit 1;
  if not found then
    return query select null::uuid, null::uuid, null::text, null::text, 'invalid_code'::text;
    return;
  end if;

  select be.is_active into v_existing_active
  from public.batch_enrollments as be
  where be.batch_id = v_batch.id and be.student_id = v_student_id;
  if found then
    if v_existing_active then
      select u.full_name into v_teacher_name
      from public.users as u where u.id = v_batch.teacher_id;
      return query select null::uuid, v_batch.id, v_batch.name,
        coalesce(v_teacher_name, 'Teacher'), 'already_enrolled'::text;
    else
      return query select null::uuid, null::uuid, null::text, null::text, 'removed'::text;
    end if;
    return;
  end if;

  select r.* into v_existing_request
  from public.batch_join_requests as r
  where r.batch_id = v_batch.id
    and r.student_id = v_student_id
    and r.status = 'pending'
  for update;
  if found then
    select u.full_name into v_teacher_name
    from public.users as u where u.id = v_batch.teacher_id;
    return query select v_existing_request.id, v_batch.id, v_batch.name,
      coalesce(v_teacher_name, 'Teacher'), 'pending'::text;
    return;
  end if;

  insert into public.batch_join_requests (batch_id, student_id)
  values (v_batch.id, v_student_id)
  returning * into v_existing_request;

  select u.full_name into v_teacher_name
  from public.users as u where u.id = v_batch.teacher_id;
  return query select v_existing_request.id, v_batch.id, v_batch.name,
    coalesce(v_teacher_name, 'Teacher'), 'pending'::text;
end;
$function$;

create or replace function public.get_my_batch_join_requests()
returns table (
  request_id uuid,
  batch_id uuid,
  batch_name text,
  status text,
  requested_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  if app.current_user_id() is null or app.current_user_role() is distinct from 'student' then
    raise exception 'Students only';
  end if;

  return query
  select r.id, r.batch_id, b.name, r.status, r.requested_at
  from public.batch_join_requests as r
  join public.batches as b on b.id = r.batch_id
  where r.student_id = app.current_user_id()
  order by r.requested_at desc;
end;
$function$;

create or replace function public.get_batch_join_requests(p_batch_id uuid)
returns table (
  request_id uuid,
  student_id uuid,
  student_name text,
  requested_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher'
    or not public.is_batch_teacher(p_batch_id) then
    raise exception 'Not authorized to view these requests';
  end if;

  return query
  select r.id, r.student_id, u.full_name, r.requested_at
  from public.batch_join_requests as r
  join public.users as u on u.id = r.student_id
  where r.batch_id = p_batch_id and r.status = 'pending'
  order by r.requested_at asc;
end;
$function$;

create or replace function public.decide_batch_join_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_request public.batch_join_requests%rowtype;
  v_existing_active boolean;
  v_write_count integer;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 500 then
    raise exception 'Decision note is too long';
  end if;

  select r.* into v_request
  from public.batch_join_requests as r
  where r.id = p_request_id
  for update;
  if not found or not public.is_batch_teacher(v_request.batch_id) then
    raise exception 'Join request not found or unauthorized';
  end if;
  if v_request.status <> 'pending' then
    return v_request.status;
  end if;

  if p_decision = 'approved' then
    select be.is_active into v_existing_active
    from public.batch_enrollments as be
    where be.batch_id = v_request.batch_id and be.student_id = v_request.student_id
    for update;
    if found and not v_existing_active then
      raise exception 'This student was previously removed from the batch';
    end if;

    insert into public.batch_enrollments (batch_id, student_id, is_active)
    values (v_request.batch_id, v_request.student_id, true)
    on conflict (batch_id, student_id) do update
      set is_active = true
      where public.batch_enrollments.is_active;
    get diagnostics v_write_count = row_count;
    if v_write_count = 0 then
      raise exception 'This student was previously removed from the batch';
    end if;
  end if;

  update public.batch_join_requests
  set status = p_decision,
      decided_at = pg_catalog.now(),
      decided_by = v_teacher_id,
      decision_note = v_note
  where id = v_request.id;

  return p_decision;
end;
$function$;

create or replace function public.request_student_device_approval(
  p_batch_id uuid,
  p_opaque_install_key text,
  p_display_label text
)
returns table (request_id uuid, request_status text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_student_id uuid := app.current_user_id();
  v_hash text;
  v_request_id uuid;
  v_status text;
begin
  if v_student_id is null or app.current_user_role() is distinct from 'student' then
    raise exception 'Students only';
  end if;
  if p_opaque_install_key is null or pg_catalog.char_length(p_opaque_install_key) < 32
     or pg_catalog.char_length(p_opaque_install_key) > 256 then
    raise exception 'Invalid device approval key';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_display_label, ''))) not between 1 and 80 then
    raise exception 'Device label must be between 1 and 80 characters';
  end if;
  if not exists (
    select 1 from public.batch_enrollments as be
    where be.batch_id = p_batch_id and be.student_id = v_student_id and be.is_active
  ) then
    raise exception 'Active batch enrollment not found';
  end if;

  v_hash := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(p_opaque_install_key, 'UTF8')),
    'hex'
  );
  select d.id, d.status into v_request_id, v_status
  from public.student_device_approvals as d
  where d.batch_id = p_batch_id
    and d.student_id = v_student_id
    and d.device_key_hash = v_hash
    and d.status in ('pending', 'approved')
  order by d.requested_at desc
  limit 1;

  if v_request_id is null then
    insert into public.student_device_approvals (batch_id, student_id, device_key_hash, display_label)
    values (p_batch_id, v_student_id, v_hash, pg_catalog.btrim(p_display_label))
    returning id, status into v_request_id, v_status;
  end if;
  return query select v_request_id, v_status;
end;
$function$;

create or replace function public.get_teacher_device_approvals(p_batch_id uuid)
returns table (
  request_id uuid,
  student_id uuid,
  student_name text,
  student_email text,
  device_label text,
  request_status text,
  requested_at timestamptz,
  reviewed_at timestamptz,
  rejection_reason text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if not public.is_batch_teacher(p_batch_id) then
    raise exception 'Batch not found or unauthorized';
  end if;

  return query
  select d.id, d.student_id, coalesce(u.full_name, 'Student'), u.email,
         d.display_label, d.status, d.requested_at, d.reviewed_at, d.rejection_reason
  from public.student_device_approvals as d
  join public.users as u on u.id = d.student_id
  where d.batch_id = p_batch_id
  order by case d.status when 'pending' then 0 when 'approved' then 1 else 2 end,
           d.requested_at desc;
end;
$function$;

create or replace function public.decide_student_device_request(
  p_request_id uuid,
  p_decision text,
  p_reason text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_status text;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid device decision';
  end if;

  update public.student_device_approvals as d
  set status = p_decision,
      reviewed_at = pg_catalog.now(),
      reviewed_by = v_teacher_id,
      rejection_reason = case when p_decision = 'rejected'
        then nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_reason, '')), 500), '')
        else null end
  from public.batches as b
  where d.id = p_request_id
    and b.id = d.batch_id
    and b.teacher_id = v_teacher_id
    and d.status = 'pending'
  returning d.status into v_status;

  if v_status is null then
    select d.status into v_status
    from public.student_device_approvals as d
    join public.batches as b on b.id = d.batch_id and b.teacher_id = v_teacher_id
    where d.id = p_request_id;
    if v_status is null then
      raise exception 'Device request not found or unauthorized';
    end if;
    return v_status;
  end if;
  return v_status;
end;
$function$;

create or replace function public.get_teacher_student_record(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_record jsonb;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if not exists (
    select 1
    from public.batch_enrollments as be
    join public.batches as b on b.id = be.batch_id
    where be.student_id = p_student_id and b.teacher_id = v_teacher_id
  ) then
    raise exception 'Student not found in your batches';
  end if;

  select pg_catalog.jsonb_build_object(
    'student', pg_catalog.jsonb_build_object(
      'id', u.id,
      'full_name', u.full_name,
      'email', u.email,
      'phone', u.phone,
      'created_at', u.created_at,
      'roll_number', sp.roll_number
    ),
    'batches', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', b.id,
        'name', b.name,
        'subject', b.subject,
        'is_active', be.is_active,
        'enrolled_at', be.enrolled_at
      ) order by b.name)
      from public.batch_enrollments as be
      join public.batches as b on b.id = be.batch_id and b.teacher_id = v_teacher_id
      where be.student_id = p_student_id
    ), '[]'::jsonb),
    'results', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'exam_id', latest.exam_id,
        'exam_title', latest.exam_title,
        'submitted_at', latest.submitted_at,
        'total_score', latest.total_score,
        'total_marks', latest.total_marks,
        'grading_status', latest.grading_status,
        'results_released_at', latest.results_released_at
      ) order by latest.submitted_at desc)
      from (
        select e.id as exam_id,
               e.title as exam_title,
               s.submitted_at,
               s.total_score,
               e.total_marks,
               s.grading_status,
               s.results_released_at
        from public.exam_submissions as s
        join public.exams as e on e.id = s.exam_id and e.teacher_id = v_teacher_id
        where s.student_id = p_student_id and s.submitted_at is not null
        order by s.submitted_at desc
        limit 20
      ) as latest
    ), '[]'::jsonb),
    'notes', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'batch_id', n.batch_id,
        'batch_name', b.name,
        'note', n.note,
        'updated_at', n.updated_at
      ) order by n.updated_at desc)
      from public.teacher_student_notes as n
      join public.batches as b on b.id = n.batch_id and b.teacher_id = v_teacher_id
      where n.student_id = p_student_id
    ), '[]'::jsonb),
    'devices', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'batch_id', d.batch_id,
        'batch_name', b.name,
        'device_label', d.display_label,
        'status', d.status,
        'requested_at', d.requested_at,
        'reviewed_at', d.reviewed_at
      ) order by d.requested_at desc)
      from public.student_device_approvals as d
      join public.batches as b on b.id = d.batch_id and b.teacher_id = v_teacher_id
      where d.student_id = p_student_id
    ), '[]'::jsonb)
  ) into v_record
  from public.users as u
  left join public.student_profile_details as sp on sp.student_id = u.id
  where u.id = p_student_id and u.role = 'student';

  if v_record is null then
    raise exception 'Student profile not found';
  end if;
  return v_record;
end;
$function$;

create or replace function public.create_student_import_job(p_batch_id uuid, p_rows jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_job_id uuid;
  v_row record;
  v_email text;
  v_name text;
  v_roll text;
  v_issues text[];
  v_state text;
  v_number integer := 0;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if not public.is_batch_teacher(p_batch_id) then
    raise exception 'Batch not found or unauthorized';
  end if;
  if pg_catalog.jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Import rows must be a JSON array';
  end if;
  if pg_catalog.jsonb_array_length(p_rows) not between 1 and 300 then
    raise exception 'Import must contain between 1 and 300 rows';
  end if;

  insert into public.student_import_jobs (teacher_id, batch_id, row_count)
  values (v_teacher_id, p_batch_id, pg_catalog.jsonb_array_length(p_rows))
  returning id into v_job_id;

  for v_row in select value from pg_catalog.jsonb_array_elements(p_rows) loop
    v_number := v_number + 1;
    v_name := pg_catalog.left(pg_catalog.btrim(coalesce(v_row.value->>'full_name', '')), 100);
    v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(v_row.value->>'email', '')));
    v_roll := nullif(pg_catalog.left(pg_catalog.btrim(coalesce(v_row.value->>'roll_number', '')), 80), '');
    v_issues := array[]::text[];
    if pg_catalog.char_length(v_name) < 2 then
      v_issues := pg_catalog.array_append(v_issues, 'Name must contain at least 2 characters.');
    end if;
    if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$' then
      v_issues := pg_catalog.array_append(v_issues, 'Enter a valid email address.');
    end if;
    if exists (
      select 1 from public.users as u
      where pg_catalog.lower(u.email) = v_email
    ) then
      v_issues := pg_catalog.array_append(v_issues, 'An Orbit account already uses this email.');
    end if;
    if exists (
      select 1 from public.student_import_rows as r
      where r.job_id = v_job_id and r.email_normalized = v_email
    ) then
      v_issues := pg_catalog.array_append(v_issues, 'Duplicate email in this file.');
    end if;
    v_state := case
      when pg_catalog.cardinality(v_issues) = 0 then 'ready'
      when v_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}$'
        and exists (
          select 1 from public.users as u
          where pg_catalog.lower(u.email) = v_email
        ) then 'duplicate'
      else 'invalid'
    end;
    insert into public.student_import_rows (
      job_id, row_number, full_name, email, email_normalized, roll_number, state, issues
    ) values (
      v_job_id, v_number, v_name, v_email, v_email, v_roll, v_state, v_issues
    );
  end loop;
  return v_job_id;
end;
$function$;

create or replace function public.get_student_import_rows(p_job_id uuid)
returns table (
  job_id uuid,
  batch_id uuid,
  row_id uuid,
  row_number integer,
  full_name text,
  email text,
  roll_number text,
  row_state text,
  issues text[],
  clerk_invitation_id text,
  error_message text
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;
  if not exists (
    select 1 from public.student_import_jobs as j
    where j.id = p_job_id and j.teacher_id = v_teacher_id
  ) then
    raise exception 'Import job not found or unauthorized';
  end if;

  return query
  select j.id, j.batch_id, r.id, r.row_number, r.full_name, r.email, r.roll_number,
         r.state, r.issues, r.clerk_invitation_id, r.error_message
  from public.student_import_jobs as j
  join public.student_import_rows as r on r.job_id = j.id
  where j.id = p_job_id and j.teacher_id = v_teacher_id
  order by r.row_number;
end;
$function$;

create or replace function public.record_student_import_invitation(
  p_job_id uuid,
  p_row_id uuid,
  p_invitation_id text,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_state text;
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teachers only';
  end if;

  update public.student_import_rows as r
  set state = case when p_invitation_id is not null then 'invited' else 'failed' end,
      clerk_invitation_id = p_invitation_id,
      error_message = case when p_invitation_id is null
        then pg_catalog.left(pg_catalog.btrim(coalesce(p_error, 'Invitation could not be sent.')), 500)
        else null end
  from public.student_import_jobs as j
  where r.id = p_row_id
    and r.job_id = p_job_id
    and r.job_id = j.id
    and j.teacher_id = v_teacher_id
    and r.state in ('ready', 'failed')
  returning r.state into v_state;
  if v_state is null then
    raise exception 'Import row not found, already processed, or unauthorized';
  end if;

  update public.student_import_jobs as j
  set invited_count = (
        select pg_catalog.count(*) from public.student_import_rows as r
        where r.job_id = j.id and r.state = 'invited'
      ),
      failed_count = (
        select pg_catalog.count(*) from public.student_import_rows as r
        where r.job_id = j.id and r.state = 'failed'
      ),
      status = case
        when not exists (
          select 1 from public.student_import_rows as r
          where r.job_id = j.id and r.state in ('ready', 'failed')
        ) and exists (
          select 1 from public.student_import_rows as r
          where r.job_id = j.id and r.state = 'failed'
        ) then 'partial'
        when not exists (
          select 1 from public.student_import_rows as r
          where r.job_id = j.id and r.state in ('ready', 'failed')
        ) then 'completed'
        else 'inviting'
      end,
      updated_at = pg_catalog.now()
  where j.id = p_job_id and j.teacher_id = v_teacher_id;

  return v_state;
end;
$function$;

-- Server-only Clerk callback after the verified Clerk signup has been linked
-- to an Orbit student. Central grants must restrict this RPC to service_role.
create or replace function public.complete_student_import_signup(p_row_id uuid, p_student_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_row public.student_import_rows%rowtype;
  v_job public.student_import_jobs%rowtype;
  v_existing_active boolean;
begin
  if (select auth.jwt() ->> 'role') is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;

  select * into v_row
  from public.student_import_rows as r
  where r.id = p_row_id
  for update;
  if v_row.id is null or v_row.state not in ('invited', 'accepted') then
    return false;
  end if;
  select * into v_job
  from public.student_import_jobs as j
  where j.id = v_row.job_id;
  if v_job.id is null then
    return false;
  end if;
  if not exists (
    select 1 from public.users as u
    where u.id = p_student_id
      and u.role = 'student'
      and pg_catalog.lower(u.email) = v_row.email_normalized
  ) then
    return false;
  end if;

  select be.is_active into v_existing_active
  from public.batch_enrollments as be
  where be.batch_id = v_job.batch_id and be.student_id = p_student_id
  for update;
  if found and not v_existing_active then
    return false;
  end if;
  if not found then
    insert into public.batch_enrollments (batch_id, student_id, is_active)
    values (v_job.batch_id, p_student_id, true)
    on conflict (batch_id, student_id) do nothing;
    if not exists (
      select 1 from public.batch_enrollments as be
      where be.batch_id = v_job.batch_id
        and be.student_id = p_student_id
        and be.is_active
    ) then
      return false;
    end if;
  end if;

  insert into public.student_profile_details (student_id, roll_number)
  values (p_student_id, v_row.roll_number)
  on conflict (student_id) do update
    set roll_number = coalesce(excluded.roll_number, public.student_profile_details.roll_number);
  update public.student_import_rows
  set state = 'accepted', student_id = p_student_id
  where id = p_row_id;
  return true;
end;
$function$;
