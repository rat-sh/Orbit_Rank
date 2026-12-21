-- Clerk is the authentication provider. Supabase JWT verification exposes the
-- verified Clerk subject through auth.jwt()->>'sub'; Orbit keeps its own UUIDs.
-- Table privileges and RLS policies are defined centrally in later migrations.

create schema if not exists app;

create or replace function app.current_user_id()
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  return (
    select u.id
    from public.users as u
    where u.clerk_user_id = (select auth.jwt() ->> 'sub')
  );
end;
$function$;

create or replace function app.current_user_role()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  return (
    select u.role
    from public.users as u
    where u.clerk_user_id = (select auth.jwt() ->> 'sub')
  );
end;
$function$;

-- Compatibility RPCs retained for existing application calls and migrations.
create or replace function public.current_app_user_id()
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  return app.current_user_id();
end;
$function$;

create or replace function public.current_user_role()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
begin
  return app.current_user_role();
end;
$function$;

create or replace function public.is_batch_teacher(p_batch_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_is_batch_teacher boolean;
begin
  if app.current_user_role() is distinct from 'teacher' then
    return false;
  end if;

  select exists (
    select 1
    from public.batches as b
    where b.id = p_batch_id
      and b.teacher_id = app.current_user_id()
  ) into v_is_batch_teacher;

  return coalesce(v_is_batch_teacher, false);
end;
$function$;
