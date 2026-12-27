-- ZORA anti-cheat, warnings, user reports, suspensions, appeals and moderation audit.
-- Additive only: new tables, new columns on user_reports, indexes, functions, triggers and RLS.
-- Works on plain PostgreSQL (tests) and on Supabase (policies read the PostgREST JWT sub claim
-- through zora_auth_uid(), so no auth schema is required to apply the migration).

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

create table if not exists "user_moderation_status" (
  "user_id" uuid primary key references "users"("id") on delete cascade,
  "status" text not null default 'active',
  "warning_count" integer not null default 0,
  "risk_score" integer not null default 0,
  "last_signal" text,
  "suspended_at" timestamp with time zone,
  "suspension_reason" text,
  "updated_at" timestamp with time zone not null default now(),
  constraint "user_moderation_status_status_check" check ("status" in ('active', 'warned', 'suspended')),
  constraint "user_moderation_status_warning_count_check" check ("warning_count" >= 0),
  constraint "user_moderation_status_risk_score_check" check ("risk_score" >= 0)
);
create index if not exists "user_moderation_status_status_idx" on "user_moderation_status" ("status");

create table if not exists "anti_cheat_events" (
  "id" uuid primary key default gen_random_uuid(),
  "user_id" uuid references "users"("id") on delete cascade,
  "kind" text not null,
  "severity" text not null default 'low',
  "weight" integer not null default 0,
  "dedupe_key" text,
  "signals" jsonb not null default '{}'::jsonb,
  "path" text,
  "ip_hash" text,
  "created_at" timestamp with time zone not null default now(),
  constraint "anti_cheat_events_severity_check" check ("severity" in ('low', 'medium', 'high', 'critical')),
  constraint "anti_cheat_events_weight_check" check ("weight" >= 0)
);
create unique index if not exists "anti_cheat_events_dedupe_unique" on "anti_cheat_events" ("user_id", "dedupe_key") where "dedupe_key" is not null;
create index if not exists "anti_cheat_events_user_created_idx" on "anti_cheat_events" ("user_id", "created_at" desc);
create index if not exists "anti_cheat_events_kind_created_idx" on "anti_cheat_events" ("kind", "created_at" desc);

create table if not exists "user_warnings" (
  "id" uuid primary key default gen_random_uuid(),
  "user_id" uuid not null references "users"("id") on delete cascade,
  "incident_key" text not null,
  "strike_number" integer not null,
  "severity" text not null default 'warning',
  "reason" text not null,
  "evidence" jsonb not null default '{}'::jsonb,
  "status" text not null default 'active',
  "issued_by" uuid references "users"("id") on delete set null,
  "revoked_by" uuid references "users"("id") on delete set null,
  "revoked_at" timestamp with time zone,
  "revoke_reason" text,
  "created_at" timestamp with time zone not null default now(),
  constraint "user_warnings_strike_check" check ("strike_number" between 1 and 4),
  constraint "user_warnings_severity_check" check ("severity" in ('warning', 'serious', 'final', 'critical')),
  constraint "user_warnings_status_check" check ("status" in ('active', 'revoked'))
);
create unique index if not exists "user_warnings_incident_unique" on "user_warnings" ("user_id", "incident_key");
create index if not exists "user_warnings_user_idx" on "user_warnings" ("user_id", "created_at" desc);

create table if not exists "account_suspensions" (
  "id" uuid primary key default gen_random_uuid(),
  "user_id" uuid not null references "users"("id") on delete cascade,
  "category" text not null default 'other',
  "reason" text not null,
  "evidence" jsonb not null default '{}'::jsonb,
  "source" text not null default 'system',
  "suspended_by" uuid references "users"("id") on delete set null,
  "starts_at" timestamp with time zone not null default now(),
  "ends_at" timestamp with time zone,
  "status" text not null default 'active',
  "lifted_by" uuid references "users"("id") on delete set null,
  "lifted_at" timestamp with time zone,
  "lift_reason" text,
  constraint "account_suspensions_source_check" check ("source" in ('system', 'admin', 'database')),
  constraint "account_suspensions_status_check" check ("status" in ('active', 'lifted', 'expired'))
);
create unique index if not exists "account_suspensions_active_unique" on "account_suspensions" ("user_id") where "status" = 'active';
create index if not exists "account_suspensions_user_idx" on "account_suspensions" ("user_id", "starts_at" desc);

create table if not exists "suspension_appeals" (
  "id" uuid primary key default gen_random_uuid(),
  "user_id" uuid not null references "users"("id") on delete cascade,
  "suspension_id" uuid not null references "account_suspensions"("id") on delete cascade,
  "explanation" text not null,
  "evidence" jsonb not null default '{}'::jsonb,
  "status" text not null default 'pending',
  "reviewed_by" uuid references "users"("id") on delete set null,
  "reviewed_at" timestamp with time zone,
  "decision_note" text,
  "created_at" timestamp with time zone not null default now(),
  "updated_at" timestamp with time zone not null default now(),
  constraint "suspension_appeals_status_check" check ("status" in ('pending', 'under_review', 'approved', 'rejected'))
);
create unique index if not exists "suspension_appeals_open_unique" on "suspension_appeals" ("suspension_id") where "status" in ('pending', 'under_review');
create index if not exists "suspension_appeals_user_idx" on "suspension_appeals" ("user_id", "created_at" desc);
create index if not exists "suspension_appeals_status_idx" on "suspension_appeals" ("status", "created_at");

create table if not exists "moderation_audit_logs" (
  "id" uuid primary key default gen_random_uuid(),
  "admin_id" uuid references "users"("id") on delete set null,
  "action" text not null,
  "target_user_id" uuid references "users"("id") on delete set null,
  "reason" text not null default '',
  "previous_state" jsonb not null default '{}'::jsonb,
  "new_state" jsonb not null default '{}'::jsonb,
  "created_at" timestamp with time zone not null default now()
);
create index if not exists "moderation_audit_logs_created_idx" on "moderation_audit_logs" ("created_at" desc);
create index if not exists "moderation_audit_logs_target_idx" on "moderation_audit_logs" ("target_user_id", "created_at" desc);

/* Extend the existing user_reports table instead of creating a parallel report table. */
alter table "user_reports" add column if not exists "target_user_id" uuid references "users"("id") on delete set null;
alter table "user_reports" add column if not exists "category" text;
alter table "user_reports" add column if not exists "description" text;
alter table "user_reports" add column if not exists "evidence" jsonb not null default '{}'::jsonb;
alter table "user_reports" add column if not exists "severity" text not null default 'normal';
alter table "user_reports" add column if not exists "verified" boolean not null default false;
alter table "user_reports" add column if not exists "reviewed_by" uuid references "users"("id") on delete set null;
alter table "user_reports" add column if not exists "reviewed_at" timestamp with time zone;
alter table "user_reports" add column if not exists "resolution_note" text;

create unique index if not exists "user_reports_open_unique"
  on "user_reports" ("reporter_id", "target_user_id", "category")
  where "status" = 'open' and "target_user_id" is not null and "category" is not null;
create index if not exists "user_reports_target_user_idx" on "user_reports" ("target_user_id", "created_at" desc);
create index if not exists "user_reports_reporter_created_idx" on "user_reports" ("reporter_id", "created_at" desc);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

-- Reads the PostgREST JWT subject without depending on the auth schema.
create or replace function public.zora_auth_uid()
returns uuid
language plpgsql
stable
as $$
declare
  v text;
begin
  begin
    v := nullif(current_setting('request.jwt.claim.sub', true), '');
  exception when others then
    v := null;
  end;
  if v is null then
    begin
      v := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub';
    exception when others then
      v := null;
    end;
  end if;
  if v is null then
    return null;
  end if;
  begin
    return v::uuid;
  exception when others then
    return null;
  end;
end;
$$;

create or replace function public.zora_is_admin(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users u
    where u.id = p_user and u.role = 'admin' and u.deleted_at is null
  );
$$;

/* ------------------------------------------------------------------ */
/* Atomic moderation functions                                         */
/* ------------------------------------------------------------------ */

create or replace function public.zora_ensure_moderation(p_user uuid)
returns public.user_moderation_status
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.user_moderation_status;
begin
  if not exists (select 1 from public.users u where u.id = p_user and u.deleted_at is null) then
    raise exception 'user_not_found';
  end if;
  insert into public.user_moderation_status (user_id) values (p_user)
  on conflict (user_id) do nothing;
  select * into v_row from public.user_moderation_status where user_id = p_user;
  return v_row;
end;
$$;

-- Resolves the acting administrator. Direct database/service sessions pass p_actor explicitly;
-- a PostgREST caller can never act without an admin role.
create or replace function public.zora_require_admin(p_actor uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := p_actor;
  v_jwt uuid := public.zora_auth_uid();
begin
  if v_actor is null and v_jwt is not null then
    v_actor := v_jwt;
  end if;
  if v_actor is null then
    if v_jwt is not null then
      raise exception 'admin_required';
    end if;
    return null;
  end if;
  if not public.zora_is_admin(v_actor) then
    raise exception 'admin_required';
  end if;
  return v_actor;
end;
$$;

create or replace function public.zora_notify(p_user uuid, p_kind text, p_body text, p_href text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.notifications (user_id, kind, body, href)
  values (p_user, p_kind, left(p_body, 240), p_href);
$$;

create or replace function public.zora_audit(
  p_admin uuid,
  p_action text,
  p_target uuid,
  p_reason text,
  p_previous jsonb,
  p_new jsonb
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.moderation_audit_logs (admin_id, action, target_user_id, reason, previous_state, new_state)
  values (p_admin, p_action, p_target, coalesce(p_reason, ''), coalesce(p_previous, '{}'::jsonb), coalesce(p_new, '{}'::jsonb));
$$;

create or replace function public.zora_issue_warning(
  p_user uuid,
  p_incident_key text,
  p_reason text,
  p_severity text default 'warning',
  p_evidence jsonb default '{}'::jsonb,
  p_actor uuid default null,
  p_suspend boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_mod public.user_moderation_status;
  v_existing public.user_warnings;
  v_strike integer;
  v_severity text;
  v_suspended boolean := false;
  v_suspension public.account_suspensions;
  v_prev jsonb;
  v_new jsonb;
  v_warning_id uuid;
  v_now timestamptz := now();
begin
  if p_user is null or p_incident_key is null or length(trim(p_incident_key)) = 0 then
    raise exception 'bad_warning_request';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;
  v_actor := public.zora_require_admin(p_actor);
  perform public.zora_ensure_moderation(p_user);

  select * into v_mod from public.user_moderation_status where user_id = p_user for update;

  select * into v_existing from public.user_warnings
  where user_id = p_user and incident_key = left(p_incident_key, 160)
  limit 1;
  if found then
    select * into v_suspension from public.account_suspensions
    where user_id = p_user and status = 'active' limit 1;
    return jsonb_build_object(
      'duplicate', true,
      'warningId', v_existing.id,
      'strike', v_existing.strike_number,
      'severity', v_existing.severity,
      'status', v_mod.status,
      'warningCount', v_mod.warning_count,
      'suspended', (v_suspension.id is not null)
    );
  end if;

  v_strike := least(v_mod.warning_count + 1, 4);
  if p_severity = 'critical' then
    v_severity := 'critical';
  elsif v_strike >= 4 then
    v_severity := 'final';
  elsif v_strike = 3 then
    v_severity := 'final';
  elsif v_strike = 2 then
    v_severity := 'serious';
  else
    v_severity := 'warning';
  end if;

  insert into public.user_warnings (user_id, incident_key, strike_number, severity, reason, evidence, issued_by, created_at)
  values (p_user, left(p_incident_key, 160), v_strike, v_severity, left(p_reason, 500), coalesce(p_evidence, '{}'::jsonb), v_actor, v_now)
  returning id into v_warning_id;

  v_prev := jsonb_build_object('status', v_mod.status, 'warningCount', v_mod.warning_count, 'suspended', v_mod.status = 'suspended');
  v_suspended := (v_strike >= 4) or p_suspend or (p_severity = 'critical');
  v_new := jsonb_build_object('status', case when v_suspended then 'suspended' else 'warned' end, 'warningCount', v_mod.warning_count + 1, 'strike', v_strike, 'severity', v_severity, 'suspended', v_suspended);

  update public.user_moderation_status
  set warning_count = v_mod.warning_count + 1,
      status = case when v_suspended then 'suspended' else 'warned' end,
      last_signal = left(p_incident_key, 160),
      suspended_at = case when v_suspended then coalesce(suspended_at, v_now) else suspended_at end,
      suspension_reason = case when v_suspended then left(p_reason, 500) else suspension_reason end,
      updated_at = v_now
  where user_id = p_user;

  if v_suspended then
    select * into v_suspension from public.account_suspensions where user_id = p_user and status = 'active' limit 1;
    if v_suspension.id is null then
      insert into public.account_suspensions (user_id, category, reason, evidence, source, suspended_by, starts_at)
      values (
        p_user,
        case when p_severity = 'critical' then 'security_exploitation' else 'cheating' end,
        left(p_reason, 500),
        coalesce(p_evidence, '{}'::jsonb) || jsonb_build_object('strike', v_strike, 'severity', v_severity, 'incidentKey', p_incident_key),
        case when v_actor is null then 'system' else 'admin' end,
        v_actor,
        v_now
      )
      returning * into v_suspension;
      update public.sessions set revoked_at = v_now where user_id = p_user and revoked_at is null;
    end if;
    perform public.zora_notify(p_user, 'moderation', 'Your account is suspended. Open your account standing page to read the reason and submit an appeal.', '/suspended');
    perform public.zora_audit(
      v_actor,
      case when v_strike >= 4 then 'moderation.auto_suspend' else 'moderation.suspend' end,
      p_user,
      left(p_reason, 500),
      v_prev,
      v_new || jsonb_build_object('suspensionId', v_suspension.id, 'source', v_suspension.source)
    );
  else
    perform public.zora_notify(
      p_user,
      'moderation',
      case v_strike
        when 1 then 'Warning 1 of 3: ' || left(p_reason, 180)
        when 2 then 'Serious warning 2 of 3: ' || left(p_reason, 170)
        else 'Final warning 3 of 3. A further confirmed violation suspends your account: ' || left(p_reason, 130)
      end,
      '/suspended'
    );
    perform public.zora_audit(v_actor, 'moderation.warning_issued', p_user, left(p_reason, 500), v_prev, v_new);
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'warningId', v_warning_id,
    'strike', v_strike,
    'severity', v_severity,
    'status', case when v_suspended then 'suspended' else 'warned' end,
    'warningCount', v_mod.warning_count + 1,
    'suspended', v_suspended,
    'suspensionId', v_suspension.id
  );
end;
$$;

create or replace function public.zora_revoke_warning(p_warning_id uuid, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_warning public.user_warnings;
  v_mod public.user_moderation_status;
  v_active integer;
  v_prev jsonb;
  v_new jsonb;
  v_status text;
begin
  v_actor := public.zora_require_admin(p_actor);
  if v_actor is null then
    raise exception 'admin_required';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;
  select * into v_warning from public.user_warnings where id = p_warning_id for update;
  if not found then
    raise exception 'warning_not_found';
  end if;
  if v_warning.status = 'revoked' then
    return jsonb_build_object('revoked', false, 'already', true);
  end if;
  perform public.zora_ensure_moderation(v_warning.user_id);
  select * into v_mod from public.user_moderation_status where user_id = v_warning.user_id for update;
  v_prev := jsonb_build_object('status', v_mod.status, 'warningCount', v_mod.warning_count, 'warningStatus', 'active');
  update public.user_warnings
  set status = 'revoked', revoked_by = v_actor, revoked_at = now(), revoke_reason = left(p_reason, 500)
  where id = p_warning_id;
  select count(*)::int into v_active from public.user_warnings where user_id = v_warning.user_id and status = 'active';
  v_status := case when v_mod.status = 'suspended' then 'suspended' when v_active > 0 then 'warned' else 'active' end;
  update public.user_moderation_status
  set warning_count = v_active, status = v_status, updated_at = now()
  where user_id = v_warning.user_id;
  v_new := jsonb_build_object('status', v_status, 'warningCount', v_active, 'warningStatus', 'revoked');
  perform public.zora_audit(v_actor, 'moderation.warning_revoked', v_warning.user_id, left(p_reason, 500), v_prev, v_new);
  return jsonb_build_object('revoked', true, 'warningCount', v_active, 'status', v_status);
end;
$$;

create or replace function public.zora_reset_warnings(p_user uuid, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_mod public.user_moderation_status;
  v_status text;
  v_prev jsonb;
  v_new jsonb;
begin
  v_actor := public.zora_require_admin(p_actor);
  if v_actor is null then
    raise exception 'admin_required';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;
  perform public.zora_ensure_moderation(p_user);
  select * into v_mod from public.user_moderation_status where user_id = p_user for update;
  v_prev := jsonb_build_object('status', v_mod.status, 'warningCount', v_mod.warning_count);
  update public.user_warnings
  set status = 'revoked', revoked_by = v_actor, revoked_at = now(), revoke_reason = left('reset: ' || p_reason, 500)
  where user_id = p_user and status = 'active';
  v_status := case when v_mod.status = 'suspended' then 'suspended' else 'active' end;
  update public.user_moderation_status
  set warning_count = 0, status = v_status, updated_at = now()
  where user_id = p_user;
  v_new := jsonb_build_object('status', v_status, 'warningCount', 0);
  perform public.zora_audit(v_actor, 'moderation.warnings_reset', p_user, left(p_reason, 500), v_prev, v_new);
  return jsonb_build_object('reset', true, 'status', v_status, 'warningCount', 0);
end;
$$;

create or replace function public.zora_suspend_user(
  p_user uuid,
  p_reason text,
  p_category text default 'manual',
  p_actor uuid default null,
  p_source text default 'admin',
  p_evidence jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_mod public.user_moderation_status;
  v_suspension public.account_suspensions;
  v_prev jsonb;
  v_new jsonb;
  v_now timestamptz := now();
  v_source text := case when p_source in ('system', 'admin', 'database') then p_source else 'admin' end;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;
  v_actor := public.zora_require_admin(p_actor);
  perform public.zora_ensure_moderation(p_user);
  select * into v_mod from public.user_moderation_status where user_id = p_user for update;
  select * into v_suspension from public.account_suspensions where user_id = p_user and status = 'active' limit 1;
  if v_suspension.id is not null then
    return jsonb_build_object('suspended', true, 'already', true, 'suspensionId', v_suspension.id, 'status', 'suspended');
  end if;
  v_prev := jsonb_build_object('status', v_mod.status, 'warningCount', v_mod.warning_count, 'suspended', false);
  insert into public.account_suspensions (user_id, category, reason, evidence, source, suspended_by, starts_at)
  values (p_user, left(coalesce(p_category, 'manual'), 60), left(p_reason, 500), coalesce(p_evidence, '{}'::jsonb), v_source, v_actor, v_now)
  returning * into v_suspension;
  update public.user_moderation_status
  set status = 'suspended', suspended_at = v_now, suspension_reason = left(p_reason, 500), updated_at = v_now
  where user_id = p_user;
  update public.sessions set revoked_at = v_now where user_id = p_user and revoked_at is null;
  v_new := jsonb_build_object('status', 'suspended', 'warningCount', v_mod.warning_count, 'suspended', true, 'suspensionId', v_suspension.id);
  perform public.zora_notify(p_user, 'moderation', 'Your account is suspended. Open your account standing page to read the reason and submit an appeal.', '/suspended');
  perform public.zora_audit(v_actor, 'moderation.suspend', p_user, left(p_reason, 500), v_prev, v_new);
  return jsonb_build_object('suspended', true, 'already', false, 'suspensionId', v_suspension.id, 'status', 'suspended');
end;
$$;

create or replace function public.zora_restore_user(p_user uuid, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_mod public.user_moderation_status;
  v_suspension public.account_suspensions;
  v_status text;
  v_prev jsonb;
  v_new jsonb;
  v_now timestamptz := now();
begin
  v_actor := public.zora_require_admin(p_actor);
  if v_actor is null then
    raise exception 'admin_required';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;
  perform public.zora_ensure_moderation(p_user);
  select * into v_mod from public.user_moderation_status where user_id = p_user for update;
  select * into v_suspension from public.account_suspensions where user_id = p_user and status = 'active' limit 1;
  v_prev := jsonb_build_object('status', v_mod.status, 'warningCount', v_mod.warning_count, 'suspended', v_suspension.id is not null);
  if v_suspension.id is not null then
    update public.account_suspensions
    set status = 'lifted', lifted_by = v_actor, lifted_at = v_now, lift_reason = left(p_reason, 500)
    where id = v_suspension.id;
  end if;
  select count(*)::int into v_mod.warning_count from public.user_warnings where user_id = p_user and status = 'active';
  v_status := case when v_mod.warning_count > 0 then 'warned' else 'active' end;
  update public.user_moderation_status
  set status = v_status, warning_count = v_mod.warning_count, suspended_at = null, suspension_reason = null, updated_at = v_now
  where user_id = p_user;
  v_new := jsonb_build_object('status', v_status, 'warningCount', v_mod.warning_count, 'suspended', false);
  if v_suspension.id is not null then
    perform public.zora_notify(p_user, 'moderation', 'Your account suspension was lifted. You can use ZORA again.', '/dashboard');
  end if;
  perform public.zora_audit(v_actor, 'moderation.restore', p_user, left(p_reason, 500), v_prev, v_new);
  return jsonb_build_object('restored', v_suspension.id is not null, 'already', v_suspension.id is null, 'status', v_status, 'warningCount', v_mod.warning_count);
end;
$$;

create or replace function public.zora_review_appeal(p_appeal_id uuid, p_actor uuid, p_decision text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid;
  v_appeal public.suspension_appeals;
  v_prev jsonb;
  v_new jsonb;
  v_restore jsonb;
  v_now timestamptz := now();
begin
  v_actor := public.zora_require_admin(p_actor);
  if v_actor is null then
    raise exception 'admin_required';
  end if;
  if p_decision not in ('under_review', 'approved', 'rejected') then
    raise exception 'bad_decision';
  end if;
  select * into v_appeal from public.suspension_appeals where id = p_appeal_id for update;
  if not found then
    raise exception 'appeal_not_found';
  end if;
  if v_appeal.status in ('approved', 'rejected') then
    raise exception 'appeal_closed';
  end if;
  if p_decision in ('approved', 'rejected') and length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'reason_required';
  end if;
  v_prev := jsonb_build_object('appealStatus', v_appeal.status, 'userId', v_appeal.user_id, 'suspensionId', v_appeal.suspension_id);
  if p_decision = 'under_review' then
    update public.suspension_appeals
    set status = 'under_review', reviewed_by = v_actor, updated_at = v_now
    where id = p_appeal_id;
    perform public.zora_notify(v_appeal.user_id, 'moderation', 'Your appeal is under review.', '/suspended');
    v_new := jsonb_build_object('appealStatus', 'under_review');
    perform public.zora_audit(v_actor, 'moderation.appeal_under_review', v_appeal.user_id, left(coalesce(p_note, ''), 500), v_prev, v_new);
    return jsonb_build_object('appealStatus', 'under_review', 'restored', false);
  end if;
  if p_decision = 'approved' then
    v_restore := public.zora_restore_user(v_appeal.user_id, v_actor, left('Appeal approved: ' || coalesce(p_note, ''), 480));
    update public.suspension_appeals
    set status = 'approved', reviewed_by = v_actor, reviewed_at = v_now, decision_note = left(coalesce(p_note, ''), 500), updated_at = v_now
    where id = p_appeal_id;
    perform public.zora_notify(v_appeal.user_id, 'moderation', 'Your appeal was approved. Your account is restored.', '/dashboard');
    v_new := jsonb_build_object('appealStatus', 'approved', 'restored', true, 'restore', v_restore);
    perform public.zora_audit(v_actor, 'moderation.appeal_approved', v_appeal.user_id, left(coalesce(p_note, ''), 500), v_prev, v_new);
    return jsonb_build_object('appealStatus', 'approved', 'restored', true);
  end if;
  update public.suspension_appeals
  set status = 'rejected', reviewed_by = v_actor, reviewed_at = v_now, decision_note = left(coalesce(p_note, ''), 500), updated_at = v_now
  where id = p_appeal_id;
  perform public.zora_notify(v_appeal.user_id, 'moderation', 'Your appeal was rejected. The suspension stays in place.', '/suspended');
  v_new := jsonb_build_object('appealStatus', 'rejected', 'restored', false);
  perform public.zora_audit(v_actor, 'moderation.appeal_rejected', v_appeal.user_id, left(coalesce(p_note, ''), 500), v_prev, v_new);
  return jsonb_build_object('appealStatus', 'rejected', 'restored', false);
end;
$$;

/* ------------------------------------------------------------------ */
/* Database-level guards                                               */
/* ------------------------------------------------------------------ */

-- Suspended accounts cannot write XP or progression rows, from any path.
create or replace function public.zora_block_suspended_progress()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.account_suspensions s
    where s.user_id = new.user_id and s.status = 'active'
  ) then
    raise exception 'account_suspended' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists "xp_events_block_suspended" on "xp_events";
create trigger "xp_events_block_suspended"
  before insert on "xp_events"
  for each row execute function public.zora_block_suspended_progress();

drop trigger if exists "learner_progress_block_suspended" on "learner_progress";
create trigger "learner_progress_block_suspended"
  before insert or update on "learner_progress"
  for each row execute function public.zora_block_suspended_progress();

-- Direct client roles cannot rewrite XP, level, rank or role columns.
create or replace function public.zora_guard_profile_progress()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.xp is distinct from old.xp or new.level is distinct from old.level or new.rank is distinct from old.rank then
      raise exception 'progress_change_not_allowed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists "profiles_guard_progress" on "profiles";
create trigger "profiles_guard_progress"
  before update on "profiles"
  for each row execute function public.zora_guard_profile_progress();

create or replace function public.zora_guard_user_role()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') and new.role is distinct from old.role then
    raise exception 'role_change_not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists "users_guard_role" on "users";
create trigger "users_guard_role"
  before update on "users"
  for each row execute function public.zora_guard_user_role();

/* ------------------------------------------------------------------ */
/* Row Level Security                                                  */
/* ------------------------------------------------------------------ */

alter table "user_moderation_status" enable row level security;
alter table "anti_cheat_events" enable row level security;
alter table "user_warnings" enable row level security;
alter table "account_suspensions" enable row level security;
alter table "suspension_appeals" enable row level security;
alter table "moderation_audit_logs" enable row level security;

-- Policies (role-agnostic; access is decided by the admin check or the JWT subject).
drop policy if exists "user_moderation_status_admin_all" on "user_moderation_status";
create policy "user_moderation_status_admin_all" on "user_moderation_status"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));
drop policy if exists "user_moderation_status_self_select" on "user_moderation_status";
create policy "user_moderation_status_self_select" on "user_moderation_status"
  for select using (user_id = public.zora_auth_uid());

drop policy if exists "anti_cheat_events_admin_all" on "anti_cheat_events";
create policy "anti_cheat_events_admin_all" on "anti_cheat_events"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));

drop policy if exists "user_warnings_admin_all" on "user_warnings";
create policy "user_warnings_admin_all" on "user_warnings"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));
drop policy if exists "user_warnings_self_select" on "user_warnings";
create policy "user_warnings_self_select" on "user_warnings"
  for select using (user_id = public.zora_auth_uid());

drop policy if exists "account_suspensions_admin_all" on "account_suspensions";
create policy "account_suspensions_admin_all" on "account_suspensions"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));
drop policy if exists "account_suspensions_self_select" on "account_suspensions";
create policy "account_suspensions_self_select" on "account_suspensions"
  for select using (user_id = public.zora_auth_uid());

drop policy if exists "suspension_appeals_admin_all" on "suspension_appeals";
create policy "suspension_appeals_admin_all" on "suspension_appeals"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));
drop policy if exists "suspension_appeals_self_select" on "suspension_appeals";
create policy "suspension_appeals_self_select" on "suspension_appeals"
  for select using (user_id = public.zora_auth_uid());

drop policy if exists "moderation_audit_logs_admin_select" on "moderation_audit_logs";
create policy "moderation_audit_logs_admin_select" on "moderation_audit_logs"
  for select using (public.zora_is_admin(public.zora_auth_uid()));

-- Reports: admins see all; a reporter sees only their own report; a reported user sees none.
alter table "user_reports" enable row level security;
drop policy if exists "user_reports_admin_all" on "user_reports";
create policy "user_reports_admin_all" on "user_reports"
  for all using (public.zora_is_admin(public.zora_auth_uid()))
  with check (public.zora_is_admin(public.zora_auth_uid()));
drop policy if exists "user_reports_reporter_select" on "user_reports";
create policy "user_reports_reporter_select" on "user_reports"
  for select using (reporter_id = public.zora_auth_uid());

/* ------------------------------------------------------------------ */
/* Privileges                                                          */
/* ------------------------------------------------------------------ */

revoke all on function public.zora_auth_uid() from public;
revoke all on function public.zora_is_admin(uuid) from public;
revoke all on function public.zora_ensure_moderation(uuid) from public;
revoke all on function public.zora_require_admin(uuid) from public;
grant execute on function public.zora_auth_uid() to public;
grant execute on function public.zora_is_admin(uuid) to public;
grant execute on function public.zora_require_admin(uuid) to public;

revoke all on function public.zora_issue_warning(uuid, text, text, text, jsonb, uuid, boolean) from public;
revoke all on function public.zora_revoke_warning(uuid, uuid, text) from public;
revoke all on function public.zora_reset_warnings(uuid, uuid, text) from public;
revoke all on function public.zora_suspend_user(uuid, text, text, uuid, text, jsonb) from public;
revoke all on function public.zora_restore_user(uuid, uuid, text) from public;
revoke all on function public.zora_review_appeal(uuid, uuid, text, text) from public;
revoke all on function public.zora_notify(uuid, text, text, text) from public;
revoke all on function public.zora_audit(uuid, text, uuid, text, jsonb, jsonb) from public;
revoke all on function public.zora_block_suspended_progress() from public;

do $$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = v_role) then
      execute format('revoke all on table public.user_moderation_status, public.anti_cheat_events, public.user_warnings, public.account_suspensions, public.suspension_appeals, public.moderation_audit_logs from %I', v_role);
      execute format('revoke insert, update, delete on table public.xp_events, public.learner_progress from %I', v_role);
      execute format('revoke update (xp, level, rank) on table public.profiles from %I', v_role);
      execute format('revoke update (role) on table public.users from %I', v_role);
      -- Supabase default privileges grant EXECUTE on new functions to anon and authenticated.
      -- Remove those grants; only authenticated/service_role are granted the RPCs below.
      execute format('revoke all on function public.zora_ensure_moderation(uuid) from %I', v_role);
      execute format('revoke all on function public.zora_issue_warning(uuid, text, text, text, jsonb, uuid, boolean) from %I', v_role);
      execute format('revoke all on function public.zora_revoke_warning(uuid, uuid, text) from %I', v_role);
      execute format('revoke all on function public.zora_reset_warnings(uuid, uuid, text) from %I', v_role);
      execute format('revoke all on function public.zora_suspend_user(uuid, text, text, uuid, text, jsonb) from %I', v_role);
      execute format('revoke all on function public.zora_restore_user(uuid, uuid, text) from %I', v_role);
      execute format('revoke all on function public.zora_review_appeal(uuid, uuid, text, text) from %I', v_role);
      execute format('revoke all on function public.zora_notify(uuid, text, text, text) from %I', v_role);
      execute format('revoke all on function public.zora_audit(uuid, text, uuid, text, jsonb, jsonb) from %I', v_role);
      execute format('revoke all on function public.zora_block_suspended_progress() from %I', v_role);
    end if;
  end loop;
  foreach v_role in array array['authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = v_role) then
      execute format('grant select, insert, update, delete on table public.user_moderation_status, public.anti_cheat_events, public.user_warnings, public.account_suspensions, public.suspension_appeals, public.moderation_audit_logs to %I', v_role);
      execute format('grant select, update on table public.user_reports to %I', v_role);
      execute format('grant execute on function public.zora_issue_warning(uuid, text, text, text, jsonb, uuid, boolean) to %I', v_role);
      execute format('grant execute on function public.zora_revoke_warning(uuid, uuid, text) to %I', v_role);
      execute format('grant execute on function public.zora_reset_warnings(uuid, uuid, text) to %I', v_role);
      execute format('grant execute on function public.zora_suspend_user(uuid, text, text, uuid, text, jsonb) to %I', v_role);
      execute format('grant execute on function public.zora_restore_user(uuid, uuid, text) to %I', v_role);
      execute format('grant execute on function public.zora_review_appeal(uuid, uuid, text, text) to %I', v_role);
    end if;
  end loop;
end
$$;

-- Speed up suspension checks used by the session join and API guards.
create index if not exists "sessions_user_active_idx" on "sessions" ("user_id") where "revoked_at" is null;
