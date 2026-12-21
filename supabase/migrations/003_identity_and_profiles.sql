-- Stable Orbit identities linked to verified Clerk subjects. There is
-- intentionally no foreign key or trigger against auth.users.

create table public.users (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text unique,
  full_name text not null,
  role text not null check (role in ('teacher', 'student', 'parent')),
  email text,
  phone text,
  preferred_language text default 'en',
  date_of_birth date,
  pin_hash text,
  pin_set_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.teachers (
  id uuid primary key references public.users(id) on delete cascade,
  institution_name text,
  subject text,
  upi_id text,
  upi_qr_url text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_teacher()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.role = 'teacher' then
    insert into public.teachers (id, plan)
    values (new.id, 'free')
    on conflict (id) do nothing;
  end if;
  return new;
end;
$function$;

create trigger on_user_teacher_created
  after insert on public.users
  for each row execute function public.handle_new_teacher();

-- Keep role/PIN changes on trusted application paths. The PIN hash is never
-- included in the public profile RPC response.
create or replace function public.prevent_user_privilege_changes()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
begin
  if new.role is distinct from old.role then
    raise exception 'Role cannot be changed';
  end if;
  if new.pin_hash is distinct from old.pin_hash then
    raise exception 'PIN hash cannot be changed directly';
  end if;
  return new;
end;
$function$;

create trigger prevent_user_privilege_changes
  before update on public.users
  for each row execute function public.prevent_user_privilege_changes();

create or replace function public.get_my_user_profile()
returns table (
  id uuid,
  full_name text,
  role text,
  email text,
  phone text,
  preferred_language text,
  date_of_birth date,
  pin_set_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select u.id,
         u.full_name,
         u.role,
         u.email,
         u.phone,
         u.preferred_language,
         u.date_of_birth,
         u.pin_set_at,
         u.created_at
  from public.users as u
  where u.id = app.current_user_id();
$function$;

create or replace function public.save_my_teacher_profile(
  p_full_name text,
  p_phone text,
  p_institution_name text,
  p_subject text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_teacher_id uuid := app.current_user_id();
  v_full_name text := pg_catalog.btrim(coalesce(p_full_name, ''));
  v_phone text := nullif(pg_catalog.btrim(coalesce(p_phone, '')), '');
  v_institution_name text := nullif(pg_catalog.btrim(coalesce(p_institution_name, '')), '');
  v_subject text := nullif(pg_catalog.btrim(coalesce(p_subject, '')), '');
begin
  if v_teacher_id is null or app.current_user_role() is distinct from 'teacher' then
    raise exception 'Teacher profile access required';
  end if;
  if pg_catalog.char_length(v_full_name) < 2 or pg_catalog.char_length(v_full_name) > 100 then
    raise exception 'Full name must be between 2 and 100 characters';
  end if;
  if v_phone is not null and pg_catalog.char_length(v_phone) > 40 then
    raise exception 'Phone number must be 40 characters or fewer';
  end if;
  if v_institution_name is not null and pg_catalog.char_length(v_institution_name) > 120 then
    raise exception 'Institute name must be 120 characters or fewer';
  end if;
  if v_subject is not null and pg_catalog.char_length(v_subject) > 120 then
    raise exception 'Subject must be 120 characters or fewer';
  end if;

  update public.users
  set full_name = v_full_name,
      phone = v_phone
  where id = v_teacher_id and role = 'teacher';

  if not found then
    raise exception 'Teacher profile was not found';
  end if;

  insert into public.teachers (id, institution_name, subject)
  values (v_teacher_id, v_institution_name, v_subject)
  on conflict (id) do update
    set institution_name = excluded.institution_name,
        subject = excluded.subject;
end;
$function$;

create table public.teacher_notification_preferences (
  teacher_id uuid primary key references public.users(id) on delete cascade,
  join_requests boolean not null default true,
  fee_claims boolean not null default true,
  live_exam_start boolean not null default true,
  student_phone_changes boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.touch_teacher_notification_preferences_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

create trigger touch_teacher_notification_preferences_updated_at
  before update on public.teacher_notification_preferences
  for each row execute function public.touch_teacher_notification_preferences_updated_at();

create table public.student_profile_details (
  student_id uuid primary key references public.users(id) on delete cascade,
  roll_number text,
  updated_at timestamptz not null default now(),
  constraint student_profile_details_roll_number_length
    check (roll_number is null or char_length(roll_number) <= 80)
);
