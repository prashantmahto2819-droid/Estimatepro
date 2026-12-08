-- Estimate Pro — delete a user for good (run once in Supabase → SQL editor; safe to run again).
-- Only the super admin can call it. It removes the person's account (they can no longer sign in) together with
-- everything that belongs to them: profile, estimates, drawings, payments, devices, activity, group memberships.
-- It cannot be undone. A super admin cannot be deleted, and nobody can delete themselves.

create or replace function public.admin_delete_user(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
  r record; n integer; total integer := 0; pass integer; left_ integer; who text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'super_admin') then
    return jsonb_build_object('ok', false, 'error', 'Only the super admin can delete a user.');
  end if;
  if p_uid is null or p_uid = auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'You cannot delete your own account.');
  end if;
  if exists (select 1 from public.profiles where id = p_uid and role = 'super_admin') then
    return jsonb_build_object('ok', false, 'error', 'A super admin cannot be deleted. Change the role first.');
  end if;
  select coalesce(name, email, p_uid::text) into who from public.profiles where id = p_uid;

  -- rows in the app's own tables that point at this person and would otherwise stop the delete (no "on delete cascade"):
  -- a few passes, because some of those rows are themselves pointed at by other rows
  for pass in 1..4 loop
    left_ := 0;
    for r in
      select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and array_length(c.conkey, 1) = 1
        and c.connamespace = 'public'::regnamespace
        and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
        and c.confdeltype not in ('c', 'n')
        and c.conrelid <> 'public.profiles'::regclass
    loop
      begin
        execute format('delete from %s where %I = $1', r.tbl, r.col) using p_uid;
        get diagnostics n = row_count; total := total + n;
      exception when foreign_key_violation then
        left_ := left_ + 1;      -- something still points at these rows: try again on the next pass
      end;
    end loop;
    exit when left_ = 0;
  end loop;

  delete from auth.users where id = p_uid;      -- the sign-in account; the profile and "on delete cascade" tables go with it
  delete from public.profiles where id = p_uid; -- in case the profile is not tied to the account by a cascade
  return jsonb_build_object('ok', true, 'name', who, 'rows', total);
exception when others then
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $$;

revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
