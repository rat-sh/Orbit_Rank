-- Calendar stores batch class sessions only. Exams remain authoritative in
-- public.exams and are rendered from scheduled_at by the calendar services.
create table public.calendar_schedules (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  schedule_date date not null,
  start_time time not null,
  duration text not null default '1 hour' check (char_length(btrim(duration)) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.calendar_schedules enable row level security;
alter table public.calendar_schedules force row level security;
revoke all on table public.calendar_schedules from public, anon;

create policy calendar_schedules_related_read
  on public.calendar_schedules for select to authenticated
  using (
    (
      teacher_id = app.current_user_id()
      and app.current_user_role() = 'teacher'
      and public.is_batch_teacher(batch_id)
    )
    or (
      app.current_user_role() = 'student'
      and exists (
        select 1
        from public.batch_enrollments as be
        where be.batch_id = calendar_schedules.batch_id
          and be.student_id = app.current_user_id()
          and be.is_active
      )
    )
  );

create policy calendar_schedules_teacher_insert
  on public.calendar_schedules for insert to authenticated
  with check (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
  );

create policy calendar_schedules_teacher_update
  on public.calendar_schedules for update to authenticated
  using (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
  )
  with check (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
  );

create policy calendar_schedules_teacher_delete
  on public.calendar_schedules for delete to authenticated
  using (
    teacher_id = app.current_user_id()
    and app.current_user_role() = 'teacher'
    and public.is_batch_teacher(batch_id)
  );

grant select, insert, update, delete on public.calendar_schedules to authenticated;

create index calendar_schedules_teacher_schedule_idx
  on public.calendar_schedules (teacher_id, schedule_date, start_time);
create index calendar_schedules_batch_schedule_idx
  on public.calendar_schedules (batch_id, schedule_date, start_time);
