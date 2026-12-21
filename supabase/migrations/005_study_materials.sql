-- Teacher-owned study repository, with optional batch-scoped visibility.
-- RLS, grants, and supporting indexes are centralized separately.

create table public.study_folders (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  batch_id uuid references public.batches(id) on delete set null,
  parent_id uuid references public.study_folders(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.study_materials (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.study_folders(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  title text not null,
  material_type text not null
    check (material_type in ('pdf', 'link', 'video_link', 'recording', 'note', 'assignment', 'practice_exam')),
  file_url text,
  external_url text,
  description text,
  created_at timestamptz not null default now()
);
