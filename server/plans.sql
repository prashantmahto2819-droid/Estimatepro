-- Estimate Pro — packages (plans) per user, and a guard on licence fields.
-- Run once in Supabase → SQL editor (safe to run again).
--
-- 1) profiles.plan    : the package of the user — 'est', 'design', 'studio' or 'office' (see js/plansdef.js).
--                       NULL = no package set = full access (trial users and every account made before packages).
--    profiles.modules : extra modules given on top of the package (e.g. '{cad}'), normally empty.
-- 2) my_plan()        : the signed-in user's own package (the app asks for it when it opens).
-- 3) admin_plans(), admin_set_plan() : the super admin sees and sets packages in the Users tab.
-- 4) ep_guard_profile : only an administrator (or the server) can change plan, modules, role, licence dates or the
--                       device limit. A user's own app can still change his name, phone and other fields.
--                       A licence field that is still empty may be filled once (sign-up / trial start keep working).

alter table public.profiles add column if not exists plan text;
alter table public.profiles add column if not exists modules text[] not null default '{}';
do $$ begin
  alter table public.profiles add constraint profiles_plan_known check (plan is null or plan in ('est', 'design', 'studio', 'office'));
exception when duplicate_object then null; end $$;

create or replace function public.ep_plan_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('super_admin', 'admin'));
$$;

create or replace function public.my_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('plan', plan, 'modules', to_jsonb(coalesce(modules, '{}'))) from profiles where id = auth.uid()),
                  jsonb_build_object('plan', null, 'modules', '[]'::jsonb));
$$;

create or replace function public.admin_plans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not ep_plan_admin() then raise exception 'only an administrator can see packages'; end if;
  return coalesce((select jsonb_object_agg(id::text, jsonb_build_object('plan', plan, 'modules', to_jsonb(coalesce(modules, '{}'))))
                   from profiles where plan is not null or cardinality(coalesce(modules, '{}')) > 0), '{}'::jsonb);
end $$;

create or replace function public.admin_set_plan(p_uid uuid, p_plan text, p_modules text[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'super_admin') then raise exception 'only the super admin can set packages'; end if;
  if p_plan is not null and p_plan not in ('est', 'design', 'studio', 'office') then raise exception 'unknown package'; end if;
  if p_modules is not null and not (p_modules <@ array['est', 'design', 'cad', 'bim', 'team']) then raise exception 'unknown module'; end if;
  update profiles set plan = nullif(p_plan, ''), modules = coalesce(p_modules, modules) where id = p_uid;
  if not found then raise exception 'user not found'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- guard: plan and licence fields change only through an administrator or the server
create or replace function public.ep_guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; o jsonb := to_jsonb(old); n jsonb := to_jsonb(new);
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then return new; end if;
  if exists (select 1 from profiles where id = auth.uid() and role in ('super_admin', 'admin')) then return new; end if;
  foreach k in array array['plan', 'modules', 'role', 'activated', 'activated_until', 'trial_ends', 'device_limit', 'blocked'] loop
    if (n -> k) is distinct from (o -> k) and (o -> k) is not null and (o -> k) <> 'null'::jsonb then
      raise exception 'only the administrator can change %', k;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists ep_guard_profile on public.profiles;
create trigger ep_guard_profile before update on public.profiles for each row execute function public.ep_guard_profile();

revoke all on function public.my_plan(), public.admin_plans(), public.admin_set_plan(uuid, text, text[]), public.ep_plan_admin() from public, anon;
grant execute on function public.my_plan(), public.admin_plans(), public.admin_set_plan(uuid, text, text[]) to authenticated;
