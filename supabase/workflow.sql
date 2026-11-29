-- Estimate Pro — versions, history (audit trail) and the review workflow (JE → AE → EE).
-- Run once in Supabase → SQL Editor. Safe to run again: it only ADDS tables, columns and functions,
-- it does not change or delete estimates, users, groups or rates.
--
--   1) estimate_versions  : saved copies of an estimate (v1, v2 …) — "Versions & review" tab, Restore
--   2) estimate_audit     : who changed what — "History" tab
--   3) est_reviews, est_review_steps : sending a version to an officer, forward / return / approve
--   4) team_members.level : designation (JE / AE / EE / SE / CE) used by the workflow
--   5) rate_log           : rate changes of the library / group / own rates, shown in "History"

-- ---------- helpers ----------
create or replace function public.ep_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('super_admin', 'admin'));
$$;

create or replace function public.ep_uname(u uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare n text;
begin
  if u is null then return ''; end if;
  begin
    execute 'select coalesce(nullif(trim(full_name), ''''), email) from public.profiles where id = $1' into n using u;
  exception when others then n := null;
  end;
  if n is null or n = '' then select email into n from auth.users where id = u; end if;
  return coalesce(n, '');
end $$;

alter table public.team_members add column if not exists level text;

create or replace function public.ep_ulevel(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select level from team_members where user_id = u and coalesce(level, '') <> ''
    order by case upper(level) when 'CE' then 1 when 'SE' then 2 when 'EE' then 3 when 'AE' then 4 when 'AEE' then 4 when 'JE' then 5 else 6 end limit 1), '');
$$;

create or replace function public.ep_same_team(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members x join team_members y on x.team_id = y.team_id where x.user_id = a and y.user_id = b);
$$;

-- ---------- tables ----------
create table if not exists public.estimate_versions (
  id uuid primary key default gen_random_uuid(),
  estimate_id text not null,
  no integer not null,
  name text,
  note text,
  kind text not null default 'manual',
  data jsonb not null,
  calc jsonb,
  total numeric,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  unique (estimate_id, no)
);

create table if not exists public.estimate_audit (
  id bigint generated always as identity primary key,
  estimate_id text not null,
  user_id uuid,
  user_name text,
  part text, item text, code text, field text,
  "old" text, "new" text,
  "at" timestamptz not null default now()
);
create index if not exists estimate_audit_est on public.estimate_audit (estimate_id, "at" desc);

create table if not exists public.est_reviews (
  id uuid primary key default gen_random_uuid(),
  estimate_id text not null unique,
  name text,
  owner uuid not null,
  owner_name text,
  version_no integer not null,
  status text not null default 'in_review',
  holder uuid, holder_name text, holder_level text,
  approved_by uuid, approved_by_name text, approved_level text, approved_at timestamptz,
  people uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.est_review_steps (
  id bigint generated always as identity primary key,
  review_id uuid not null references public.est_reviews(id) on delete cascade,
  action text not null,
  "by" uuid, by_name text, by_level text,
  to_id uuid, to_name text, to_level text,
  version_no integer,
  comment text,
  notes jsonb not null default '[]'::jsonb,
  "at" timestamptz not null default now()
);
create index if not exists est_review_steps_rev on public.est_review_steps (review_id, "at");

create table if not exists public.rate_log (
  id bigint generated always as identity primary key,
  rate_id text not null,
  scope text not null,
  op text not null,
  "old" jsonb, "new" jsonb,
  by_user uuid, by_name text,
  "at" timestamptz not null default now()
);
create index if not exists rate_log_rate on public.rate_log (rate_id, "at" desc);

-- may the signed-in user see this estimate's versions / history?  owner, an administrator, or an officer in its review
create or replace function public.ep_can_see_est(e text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from estimates where id::text = e and owner::text = auth.uid()::text)
      or ep_is_admin()
      or exists (select 1 from est_reviews r where r.estimate_id = e and auth.uid() = any (r.people));
$$;

-- ---------- row level security ----------
alter table public.estimate_versions enable row level security;
drop policy if exists estimate_versions_read on public.estimate_versions;
create policy estimate_versions_read on public.estimate_versions for select to authenticated using (ep_can_see_est(estimate_id));

alter table public.estimate_audit enable row level security;
drop policy if exists estimate_audit_read on public.estimate_audit;
create policy estimate_audit_read on public.estimate_audit for select to authenticated using (ep_can_see_est(estimate_id));
drop policy if exists estimate_audit_add on public.estimate_audit;
create policy estimate_audit_add on public.estimate_audit for insert to authenticated with check (user_id = auth.uid() and ep_can_see_est(estimate_id));

alter table public.est_reviews enable row level security;
drop policy if exists est_reviews_read on public.est_reviews;
create policy est_reviews_read on public.est_reviews for select to authenticated using (owner = auth.uid() or auth.uid() = any (people) or ep_is_admin());

alter table public.est_review_steps enable row level security;
drop policy if exists est_review_steps_read on public.est_review_steps;
create policy est_review_steps_read on public.est_review_steps for select to authenticated
  using (exists (select 1 from est_reviews r where r.id = review_id and (r.owner = auth.uid() or auth.uid() = any (r.people) or ep_is_admin())));

alter table public.rate_log enable row level security;
drop policy if exists rate_log_read on public.rate_log;
create policy rate_log_read on public.rate_log for select to authenticated
  using (scope = 'library' or by_user = auth.uid() or ep_is_admin() or (scope = 'group' and ep_same_team(by_user, auth.uid())));

grant select on public.estimate_versions, public.est_reviews, public.est_review_steps, public.rate_log to authenticated;
grant select, insert on public.estimate_audit to authenticated;

-- ---------- versions ----------
create or replace function public.save_version(est text, note text, calc jsonb, kind text default 'manual') returns integer
language plpgsql security definer set search_path = public as $$
declare e record; n integer;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select id, owner, name, data into e from estimates where id::text = est;
  if not found then raise exception 'estimate not found'; end if;
  if e.owner::text <> auth.uid()::text and not ep_is_admin() then raise exception 'only the owner of the estimate can save a version'; end if;
  perform pg_advisory_xact_lock(hashtext('epver' || est));
  select coalesce(max(no), 0) + 1 into n from estimate_versions where estimate_id = est;
  insert into estimate_versions (estimate_id, no, name, note, kind, data, calc, total, created_by, created_by_name)
  values (est, n, e.name, left(coalesce(note, ''), 500), coalesce(nullif(kind, ''), 'manual'), e.data, calc,
          case when (calc ->> 'total') ~ '^-?[0-9]+(\.[0-9]+)?$' then (calc ->> 'total')::numeric else null end,
          auth.uid(), ep_uname(auth.uid()));
  return n;
end $$;

-- ---------- review workflow ----------
create or replace function public.review_submit(est text, ver integer, to_id uuid, comment text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare e record; r record; me uuid := auth.uid(); rid uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  select id, owner, name into e from estimates where id::text = est;
  if not found then raise exception 'estimate not found'; end if;
  if e.owner::text <> me::text then raise exception 'only the owner can send the estimate for review'; end if;
  if to_id is null or to_id = me then raise exception 'choose the officer to send it to'; end if;
  if not (ep_same_team(me, to_id) or ep_is_admin()) then raise exception 'that officer is not in your group'; end if;
  if not exists (select 1 from estimate_versions where estimate_id = est and no = ver) then raise exception 'version % not found', ver; end if;
  select * into r from est_reviews where estimate_id = est for update;
  if found and r.status = 'in_review' then raise exception 'this estimate is already under review — withdraw it first'; end if;
  if found then
    update est_reviews set name = e.name, version_no = ver, status = 'in_review', holder = to_id, holder_name = ep_uname(to_id), holder_level = ep_ulevel(to_id),
      approved_by = null, approved_by_name = null, approved_level = null, approved_at = null,
      people = (select array_agg(distinct x) from unnest(r.people || me || to_id) x), updated_at = now() where id = r.id;
    rid := r.id;
  else
    insert into est_reviews (estimate_id, name, owner, owner_name, version_no, status, holder, holder_name, holder_level, people)
    values (est, e.name, me, ep_uname(me), ver, 'in_review', to_id, ep_uname(to_id), ep_ulevel(to_id), array[me, to_id]) returning id into rid;
  end if;
  update estimates set data = data - 'approval' where id::text = est and data ? 'approval';
  insert into est_review_steps (review_id, action, "by", by_name, by_level, to_id, to_name, to_level, version_no, comment)
  values (rid, 'submit', me, ep_uname(me), ep_ulevel(me), to_id, ep_uname(to_id), ep_ulevel(to_id), ver, left(coalesce(comment, ''), 2000));
  return rid;
end $$;

create or replace function public.review_act(rid uuid, act text, comment text default '', notes jsonb default '[]'::jsonb, to_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; me uuid := auth.uid(); tgt uuid; nm text; lv text;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into r from est_reviews where id = rid for update;
  if not found then raise exception 'review not found'; end if;
  if not (r.owner = me or me = any (r.people) or ep_is_admin()) then raise exception 'this review is not shared with you'; end if;
  nm := ep_uname(me); lv := ep_ulevel(me);
  if act = 'comment' then
    null;
  elsif act = 'withdraw' then
    if r.owner <> me then raise exception 'only the owner can withdraw'; end if;
    if r.status <> 'in_review' then raise exception 'the estimate is not under review'; end if;
    update est_reviews set status = 'withdrawn', holder = null, holder_name = null, holder_level = null, updated_at = now() where id = rid;
  elsif act in ('forward', 'return', 'approve') then
    if r.status <> 'in_review' or r.holder is distinct from me then raise exception 'this estimate is not waiting for you'; end if;
    if act = 'forward' then
      if to_id is null or to_id = me or to_id = r.owner then raise exception 'choose the officer to forward to'; end if;
      if not (ep_same_team(me, to_id) or ep_is_admin()) then raise exception 'that officer is not in your group'; end if;
      tgt := to_id;
      update est_reviews set holder = tgt, holder_name = ep_uname(tgt), holder_level = ep_ulevel(tgt),
        people = (select array_agg(distinct x) from unnest(r.people || tgt) x), updated_at = now() where id = rid;
    elsif act = 'return' then
      tgt := coalesce(to_id, r.owner);
      if tgt = r.owner then
        update est_reviews set status = 'returned', holder = null, holder_name = null, holder_level = null, updated_at = now() where id = rid;
      else
        if not (tgt = any (r.people)) then raise exception 'it can only be returned to someone who handled it before'; end if;
        update est_reviews set holder = tgt, holder_name = ep_uname(tgt), holder_level = ep_ulevel(tgt), updated_at = now() where id = rid;
      end if;
    else
      update est_reviews set status = 'approved', holder = null, holder_name = null, holder_level = null,
        approved_by = me, approved_by_name = nm, approved_level = lv, approved_at = now(), updated_at = now() where id = rid;
      update estimates set data = jsonb_set(coalesce(data, '{}'::jsonb), '{approval}',
        jsonb_build_object('by', nm, 'level', lv, 'at', now(), 'version', r.version_no, 'uid', me), true) where id::text = r.estimate_id;
    end if;
  else
    raise exception 'unknown action %', act;
  end if;
  if act = 'comment' then update est_reviews set updated_at = now() where id = rid; end if;
  insert into est_review_steps (review_id, action, "by", by_name, by_level, to_id, to_name, to_level, version_no, comment, notes)
  values (rid, act, me, nm, lv, tgt, case when tgt is null then null else ep_uname(tgt) end, case when tgt is null then null else ep_ulevel(tgt) end,
          r.version_no, left(coalesce(comment, ''), 2000), case when jsonb_typeof(notes) = 'array' then notes else '[]'::jsonb end);
  return jsonb_build_object('ok', true);
end $$;

-- an editable copy of the version under review, in the checking officer's own estimates
create or replace function public.review_copy(rid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r record; v record; me uuid := auth.uid(); nid text; g numeric;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into r from est_reviews where id = rid;
  if not found then raise exception 'review not found'; end if;
  if not (r.owner = me or me = any (r.people) or ep_is_admin()) then raise exception 'this review is not shared with you'; end if;
  select * into v from estimate_versions where estimate_id = r.estimate_id and no = r.version_no;
  if not found then raise exception 'version not found'; end if;
  g := case when (v.data ->> 'gst') ~ '^[0-9]+(\.[0-9]+)?$' then (v.data ->> 'gst')::numeric else 18 end;
  insert into estimates (owner, name, gst, data)
  values (me, left('Check copy — ' || coalesce(r.name, 'estimate') || ' v' || r.version_no, 200), g, v.data - 'approval')
  returning id::text into nid;
  return nid;
end $$;

-- designation of a group member: the super admin / admin, or an admin of that group
create or replace function public.set_member_level(t text, u uuid, lvl text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (ep_is_admin() or exists (select 1 from team_members where team_id::text = t and user_id = auth.uid() and role = 'admin')) then
    raise exception 'only the super admin or the group admin can set designations';
  end if;
  if coalesce(lvl, '') <> '' and upper(lvl) not in ('JE', 'AE', 'AEE', 'EE', 'SE', 'CE') then raise exception 'unknown designation'; end if;
  update team_members set level = nullif(upper(coalesce(lvl, '')), '') where team_id::text = t and user_id = u;
  if not found then raise exception 'that user is not in this group'; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.save_version(text, text, jsonb, text), public.review_submit(text, integer, uuid, text),
  public.review_act(uuid, text, text, jsonb, uuid), public.review_copy(uuid), public.set_member_level(text, uuid, text) from public, anon;
grant execute on function public.save_version(text, text, jsonb, text), public.review_submit(text, integer, uuid, text),
  public.review_act(uuid, text, text, jsonb, uuid), public.review_copy(uuid), public.set_member_level(text, uuid, text),
  public.ep_can_see_est(text), public.ep_same_team(uuid, uuid), public.ep_is_admin() to authenticated;

-- ---------- tidy up when an estimate is deleted ----------
create or replace function public.ep_est_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    delete from estimate_versions where estimate_id = old.id::text;
    delete from estimate_audit where estimate_id = old.id::text;
    delete from est_reviews where estimate_id = old.id::text;
  exception when others then null;   -- never block deleting an estimate
  end;
  return old;
end $$;
drop trigger if exists ep_est_cleanup on public.estimates;
create trigger ep_est_cleanup after delete on public.estimates for each row execute function public.ep_est_cleanup();

-- ---------- rate changes (library / group / own rates) ----------
create or replace function public.ep_rate_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare jn jsonb; jo jsonb; rid text;
begin
  begin
    if tg_op <> 'DELETE' then jn := to_jsonb(new); end if;
    if tg_op <> 'INSERT' then jo := to_jsonb(old); end if;
    rid := coalesce(jn ->> 'id', jo ->> 'id');
    if rid is not null and not (tg_op = 'UPDATE' and (jn -> 'data') is not distinct from (jo -> 'data')) then
      insert into rate_log (rate_id, scope, op, "old", "new", by_user, by_name)
      values (rid, tg_argv[0], lower(tg_op), jo -> 'data', jn -> 'data', auth.uid(), ep_uname(auth.uid()));
    end if;
  exception when others then null;   -- logging must never stop a rate from being saved
  end;
  return coalesce(new, old);
end $$;

do $$
declare x record;
begin
  for x in select * from (values ('rate_overrides', 'library'), ('team_rates', 'group'), ('user_rates', 'mine')) as t(tbl, scope) loop
    if to_regclass('public.' || x.tbl) is not null then
      execute format('drop trigger if exists ep_rate_log on public.%I', x.tbl);
      execute format('create trigger ep_rate_log after insert or update or delete on public.%I for each row execute function public.ep_rate_log(%L)', x.tbl, x.scope);
    end if;
  end loop;
end $$;

-- tell the API about the new tables and functions straight away
notify pgrst, 'reload schema';
