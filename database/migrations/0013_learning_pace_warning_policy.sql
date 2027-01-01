-- Default off. The existing table is protected by its admin-write RLS policy.
-- No identities are seeded by this migration.
alter table public.user_moderation_status
  add column if not exists learning_pace_exempt boolean not null default false;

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

  -- The server still records all signals. This setting only suppresses
  -- automated pace strikes, never admin actions or security enforcement.
  if v_mod.learning_pace_exempt and v_actor is null
     and p_incident_key like 'auto:risk:%'
     and p_severity = 'warning' and p_suspend is false
     and (
       (p_evidence->>'path' = '/api/curriculum/check'
        and p_evidence->>'kind' in ('fast_completion', 'automated_submission', 'impossible_progression'))
       or (p_evidence->>'path' = '/api/progress'
        and p_evidence->>'kind' in ('suspicious_progression', 'impossible_progression'))
     ) then
    -- Existing callers use duplicate=true for a no-op result.
    return jsonb_build_object(
      'duplicate', true, 'suppressed', true, 'warningId', null,
      'status', v_mod.status, 'warningCount', v_mod.warning_count,
      'suspended', v_mod.status = 'suspended'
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
