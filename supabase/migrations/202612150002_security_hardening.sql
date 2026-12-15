-- Security hardening (audit 2026-12-15).
-- 1. Private bucket for kamus data files: they no longer live in the git repo.
-- 2. Atomic PIN attempt counter: the lock is taken before bcrypt runs, so
--    parallel guesses cannot slip past the 5-attempt limit.
begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('kamus-data-private', 'kamus-data-private', false, 10485760)
on conflict (id) do update set public = false;

-- Returns null when this attempt may proceed, or the lock end time when locked.
-- Every call counts as an attempt; a correct PIN resets the counter afterwards.
create or replace function public.fintrack_take_pin_attempt(p_user_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked_until timestamptz;
  v_attempts integer;
begin
  select pin_locked_until, pin_failed_attempts
    into v_locked_until, v_attempts
  from public.fintrack_users
  where id = p_user_id
  for update;

  if not found then
    return null;
  end if;

  if v_locked_until is not null and v_locked_until > now() then
    return v_locked_until;
  end if;

  v_attempts := v_attempts + 1;
  update public.fintrack_users
  set pin_failed_attempts = case when v_attempts >= 5 then 0 else v_attempts end,
      pin_locked_until = case when v_attempts >= 5 then now() + interval '15 minutes' else null end,
      updated_at = now()
  where id = p_user_id;

  return null;
end;
$$;

revoke all on function public.fintrack_take_pin_attempt(uuid) from public, anon, authenticated;
grant execute on function public.fintrack_take_pin_attempt(uuid) to service_role;

notify pgrst, 'reload schema';

commit;
