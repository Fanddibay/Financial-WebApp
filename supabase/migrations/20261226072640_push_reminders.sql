-- Only the two Edge functions use these RPCs. No account, license or ledger data.
create schema if not exists fanplanner_push;
revoke all on schema fanplanner_push from public, anon, authenticated;
create table if not exists fanplanner_push.devices (
  owner_hash text primary key check (owner_hash ~ '^[0-9a-f]{64}$'),
  revision bigint not null,
  endpoint text unique,
  keys jsonb,
  zone text not null default 'UTC',
  locale text not null default 'id' check (locale in ('id','en')),
  frequency text not null default 'daily' check (frequency in ('daily','weekly','monthly','custom')),
  interval_days integer not null default 1 check (interval_days between 1 and 365),
  wall_time time not null default '09:00',
  next_at timestamptz,
  last_day date,
  last_attempt uuid,
  result text,
  updated_at timestamptz not null default now(),
  check ((endpoint is null) = (next_at is null) and (endpoint is null) = (keys is null))
);
alter table fanplanner_push.devices enable row level security;
revoke all on fanplanner_push.devices from public, anon, authenticated;
create index if not exists push_due on fanplanner_push.devices(next_at) where next_at is not null;
create index if not exists push_attempt on fanplanner_push.devices(last_attempt) where last_attempt is not null;

-- Calendar arithmetic in the selected zone avoids drifting by an hour on DST changes.
-- The first eligible date is today, Monday, or the first of a month respectively.
create or replace function fanplanner_push.next_due(
  instant timestamptz, zone text, at_time time, freq text, days integer, last_day date
) returns timestamptz language plpgsql stable set search_path = '' as $$
declare
  day date := (instant at time zone zone)::date;
  due timestamptz;
begin
  if last_day is not null then
    if freq = 'custom' then
      day := last_day + days * greatest(1, ceil((day - last_day)::numeric / days)::int);
    else
      day := greatest(day, last_day + 1);
    end if;
  end if;
  if freq = 'weekly' then
    day := day + (8 - extract(isodow from day)::int) % 7;
  elsif freq = 'monthly' and extract(day from day) <> 1 then
    day := (date_trunc('month', day::timestamp) + interval '1 month')::date;
  end if;
  due := (day + at_time) at time zone zone;
  if due <= instant then
    day := case when freq = 'monthly' then (day + interval '1 month')::date
                when freq = 'weekly' then day + 7
                when freq = 'custom' and last_day is not null then day + days
                else day + 1 end;
    due := (day + at_time) at time zone zone;
  end if;
  return due;
end;
$$;

create or replace function public.fp_push_save(
  p_owner text, p_revision bigint, p_settings jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  old fanplanner_push.devices;
  next_time timestamptz;
  tz text := p_settings->>'zone';
  freq text := p_settings->>'frequency';
  at_time time := (p_settings->>'time')::time;
  days int := (p_settings->>'days')::int;
begin
  insert into fanplanner_push.devices(owner_hash,revision) values(p_owner,0)
  on conflict(owner_hash) do nothing;
  select * into strict old from fanplanner_push.devices where owner_hash=p_owner for update;
  if p_revision < old.revision then return jsonb_build_object('stale',true); end if;
  if p_revision = old.revision then
    return jsonb_build_object('nextAt',old.next_at,'active',old.endpoint is not null);
  end if;

  if p_settings is null then
    update fanplanner_push.devices set endpoint=null,keys=null,next_at=null,revision=p_revision,
      last_attempt=null,result='disabled',updated_at=now() where owner_hash=p_owner;
    return jsonb_build_object('active',false);
  end if;
  if not exists(select from pg_timezone_names where name=tz) then
    raise exception 'Invalid time zone';
  end if;
  -- A foreground reminder already shown today counts when upgrading this install.
  if old.last_day is null and (p_settings->>'lastLocalDay')::date = (now() at time zone tz)::date then
    old.last_day := (now() at time zone tz)::date;
  end if;
  -- A refresh, locale change or endpoint rotation must not restart a custom interval.
  if old.next_at is not null and old.zone=tz and old.wall_time=at_time
     and old.frequency=freq and old.interval_days=days then
    next_time := old.next_at;
  else
    next_time := fanplanner_push.next_due(now(),tz,at_time,freq,days,old.last_day);
  end if;
  update fanplanner_push.devices set
    endpoint=p_settings->>'endpoint',keys=p_settings->'keys',locale=p_settings->>'locale',
    zone=tz,frequency=freq,interval_days=days,wall_time=at_time,next_at=next_time,
    revision=p_revision,updated_at=now(),last_attempt=null,last_day=old.last_day
  where owner_hash=p_owner;
  return jsonb_build_object('nextAt',next_time,'active',true);
end;
$$;

-- Advance the schedule in the same transaction as the claim, BEFORE the external POST.
-- A timeout after the provider accepts a request must never cause a second send.
create or replace function fanplanner_push.take_due(instant timestamptz)
returns table(attempt uuid,endpoint text,keys jsonb,locale text,slot timestamptz)
language plpgsql set search_path = '' as $$
declare
  d fanplanner_push.devices;
  local_day date;
  deliver boolean;
begin
  for d in select * from fanplanner_push.devices x where x.next_at<=instant
    order by x.next_at limit 32 for update skip locked
  loop
    local_day := (d.next_at at time zone d.zone)::date;
    deliver := d.next_at > instant - interval '30 minutes' and
       (d.last_day is null or d.last_day < local_day);
    attempt := gen_random_uuid();
    update fanplanner_push.devices set
      next_at=fanplanner_push.next_due(instant,d.zone,d.wall_time,d.frequency,d.interval_days,local_day),
      last_day=local_day,last_attempt=attempt,result=case when deliver then 'claimed' else 'skipped' end
      where owner_hash=d.owner_hash;
    if deliver then
      endpoint := d.endpoint; keys := d.keys; locale := d.locale; slot := d.next_at;
      return next;
    end if;
  end loop;
end;
$$;

create or replace function public.fp_push_finish(p_results jsonb)
returns void language sql security definer set search_path = '' as $$
  update fanplanner_push.devices d set
    result = r.status,
    endpoint = case when r.status='expired' then null else d.endpoint end,
    keys = case when r.status='expired' then null else d.keys end,
    next_at = case when r.status='expired' then null else d.next_at end,
    last_attempt = null
  from jsonb_to_recordset(p_results) as r(attempt uuid,status text)
  where d.last_attempt=r.attempt and r.status in ('accepted','expired','unknown','rejected');
$$;

revoke all on function public.fp_push_save(text,bigint,jsonb), public.fp_push_finish(jsonb)
  from public, anon, authenticated;
grant execute on function public.fp_push_save(text,bigint,jsonb), public.fp_push_finish(jsonb) to service_role;

-- Hosted Supabase only. Vault keeps the instance-specific VAPID and cron secrets
-- out of migration text, browser bundles and the cron command.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;

create or replace function public.fp_push_init(p_url text, p_keys jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  k jsonb;
begin
  select decrypted_secret::jsonb into k from vault.decrypted_secrets where name='fanplanner_vapid_v1';
  if k is not null or p_keys is null then return k; end if;
  perform pg_advisory_xact_lock(hashtext('fanplanner_vapid_v1'));
  select decrypted_secret::jsonb into k from vault.decrypted_secrets where name='fanplanner_vapid_v1';
  if k is null then
    if p_url !~ '^https://[a-z]{20}\.supabase\.co$' then raise exception 'Invalid project origin'; end if;
    perform vault.create_secret(p_keys::text,'fanplanner_vapid_v1');
    perform vault.create_secret(p_url,'fanplanner_push_url');
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),'fanplanner_push_dispatch');
    k := p_keys;
  end if;
  return k;
end;
$$;

create or replace function public.fp_push_claim(p_token text)
returns table(attempt uuid, endpoint text, keys jsonb, locale text, slot timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select from vault.decrypted_secrets where name='fanplanner_push_dispatch'
    and decrypted_secret=p_token) then raise insufficient_privilege; end if;
  return query select * from fanplanner_push.take_due(clock_timestamp());
end;
$$;

create or replace function fanplanner_push.tick()
returns void language plpgsql security definer set search_path = '' as $$
declare
  url text;
  token text;
  batches int;
begin
  -- Limit each minute to four concurrent workers. Each claims up to 32 rows.
  select (count(*) + 31) / 32 into batches from (
    select 1 from fanplanner_push.devices where next_at <= now() limit 128
  ) due;
  if batches = 0 then return; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name='fanplanner_push_url';
  select decrypted_secret into token from vault.decrypted_secrets where name='fanplanner_push_dispatch';
  if token is null or url is null then return; end if;
  for i in 1..batches loop
    perform net.http_post(url := url || '/functions/v1/push-dispatch',
      headers := jsonb_build_object('Content-Type','application/json','X-Push-Dispatch',token),
      body := '{}'::jsonb, timeout_milliseconds := 50000);
  end loop;
end;
$$;

revoke all on function public.fp_push_init(text,jsonb), public.fp_push_claim(text) from public, anon, authenticated;
grant execute on function public.fp_push_init(text,jsonb), public.fp_push_claim(text) to service_role;
revoke all on all functions in schema fanplanner_push from public, anon, authenticated;

select cron.schedule('fanplanner-reminders-v1','* * * * *', 'select fanplanner_push.tick()');
notify pgrst, 'reload schema';
