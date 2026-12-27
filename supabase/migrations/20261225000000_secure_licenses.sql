-- Upgrade in place. Existing keys, bindings and audit history are retained.
begin;
create table if not exists public.license_tokens (
  token text primary key, device_id text, status text default 'inactive', activated_at timestamptz
);
alter table public.license_tokens
  add column if not exists created_at timestamptz default now(),
  add column if not exists issuer text not null default 'legacy',
  add column if not exists lemon_order_id text;
alter table public.license_tokens alter column issuer set default 'manual';
alter table public.license_tokens drop constraint if exists license_tokens_status_check;
alter table public.license_tokens add constraint license_tokens_status_check
  check (status in ('active','inactive','disabled')) not valid;
alter table public.license_tokens validate constraint license_tokens_status_check;
create index if not exists license_normalized_lookup on public.license_tokens
  ((upper(replace(trim(token),'-',''))));
create index if not exists license_order_lookup on public.license_tokens(lemon_order_id);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(), action text not null, license_token text,
  performed_by text, source text not null default 'system', details text, created_at timestamptz default now()
);
create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

alter table public.license_tokens enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.license_tokens, public.audit_logs from public, anon, authenticated;
grant select, insert, update on public.license_tokens to authenticated, service_role;
grant select on public.audit_logs to authenticated;
grant select, insert on public.audit_logs to service_role;

-- Remove the permissive policies shipped in previous setup scripts. Restrictive
-- policies also constrain any pre-existing custom permissive policies.
drop policy if exists "Allow SELECT on license_tokens" on public.license_tokens;
drop policy if exists "Allow UPDATE on license_tokens" on public.license_tokens;
drop policy if exists "Allow SELECT on license_tokens for authenticated" on public.license_tokens;
drop policy if exists "Allow INSERT on license_tokens for authenticated" on public.license_tokens;
drop policy if exists "Allow UPDATE on license_tokens for authenticated" on public.license_tokens;
drop policy if exists "Allow SELECT on audit_logs for authenticated admins" on public.audit_logs;
drop policy if exists "Allow INSERT on audit_logs for authenticated admins" on public.audit_logs;
drop policy if exists "Allow SELECT on audit_logs for authenticated" on public.audit_logs;
drop policy if exists "Allow INSERT on audit_logs for authenticated" on public.audit_logs;
drop policy if exists license_admin_only on public.license_tokens;
drop policy if exists license_admin on public.license_tokens;
drop policy if exists audit_admin_only on public.audit_logs;
drop policy if exists audit_admin on public.audit_logs;

create policy license_admin_only on public.license_tokens as restrictive for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create policy license_admin on public.license_tokens for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create policy audit_admin_only on public.audit_logs as restrictive for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin') with check (false);
create policy audit_admin on public.audit_logs for select to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Audit writes run in the same transaction. The UI cannot forge an actor.
create or replace function public.audit_license_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  admin_action boolean := coalesce(claims -> 'app_metadata' ->> 'role' = 'admin',false);
begin
  insert into public.audit_logs(action, license_token, performed_by, source, details)
  values (
    case when tg_op = 'INSERT' then 'create' when new.status = 'active' then 'activate'
         when new.status = 'disabled' then 'update' else 'deactivate' end,
    '…' || right(new.token, 4),
    case when admin_action then coalesce(claims->>'email',claims->>'sub') else 'system' end,
    case when admin_action then 'admin_panel' when current_setting('fanplanner.source', true)='webhook'
         then 'webhook' else 'system' end,
    'License status ' || new.status
  );
  return new;
end;
$$;
revoke all on function public.audit_license_change() from public, anon, authenticated;
drop trigger if exists audit_license_change on public.license_tokens;
create trigger audit_license_change after insert or update on public.license_tokens
  for each row execute function public.audit_license_change();

-- A terminal order event arriving before a key must also prevent a later activation.
create table if not exists public.revoked_license_orders (
  order_id text primary key, created_at timestamptz not null default now()
);
alter table public.revoked_license_orders enable row level security;
revoke all on public.revoked_license_orders from public, anon, authenticated;
grant select, insert on public.revoked_license_orders to service_role;

-- Only Edge Functions may supply an externally verified order. Serialize on the
-- canonical key, including first activation, without rewriting stored tokens.
create or replace function public.license_operation(
  operation text, license_key text, device text default null, verified_order text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  canonical text := upper(replace(trim(license_key),'-',''));
  item public.license_tokens%rowtype;
  result jsonb;
  revoked boolean := false;
begin
  if operation not in ('register','disable','revoke_order','activate','deactivate','check')
     or operation is null then raise exception 'Unsupported license operation'; end if;
  if operation in ('register','disable','revoke_order') then
    perform set_config('fanplanner.source','webhook',true);
  end if;
  if verified_order is not null then
    perform pg_advisory_xact_lock(hashtextextended(verified_order,1));
    select exists(select 1 from public.revoked_license_orders where order_id=verified_order) into revoked;
  end if;
  if operation='revoke_order' then
    insert into public.revoked_license_orders(order_id) values(verified_order) on conflict do nothing;
    update public.license_tokens set status='disabled', device_id=null, activated_at=null
      where lemon_order_id=verified_order and status is distinct from 'disabled';
    return '{"success":true}';
  end if;
  if canonical is null or length(canonical)=0 then raise exception 'Missing key'; end if;
  perform pg_advisory_xact_lock(hashtextextended(canonical,0));
  if (select count(*) from public.license_tokens where upper(replace(trim(token),'-',''))=canonical)>1 then
    raise exception 'Ambiguous legacy license. Manual review required.';
  end if;
  select * into item from public.license_tokens
    where upper(replace(trim(token),'-',''))=canonical for update;

  if operation in ('register','disable') or (operation='activate' and verified_order is not null) then
    if verified_order is null then raise exception 'Missing verified order'; end if;
    if item.token is null then
      insert into public.license_tokens(token,status,issuer,lemon_order_id)
      values(license_key,case when revoked or operation='disable' then 'disabled' else 'inactive' end,
             'lemon',verified_order) returning * into item;
    elsif item.issuer='manual' or (item.lemon_order_id is not null and item.lemon_order_id<>verified_order) then
      raise exception 'License origin conflict';
    elsif item.issuer <> 'lemon' or item.lemon_order_id is null then
      update public.license_tokens set issuer='lemon', lemon_order_id=verified_order
        where token=item.token returning * into item;
    end if;
    if (revoked or operation='disable') and item.status is distinct from 'disabled' then
      update public.license_tokens set status='disabled', device_id=null, activated_at=null
        where token=item.token returning * into item;
    end if;
    if operation in ('disable','register') then return '{"success":true}'; end if;
  end if;

  if device is null or length(device)=0 then raise exception 'Missing device'; end if;
  if item.status='disabled' then return '{"success":false,"code":"INACTIVE"}'; end if;
  if operation='activate' then
    if item.token is null or (item.issuer='legacy' and
       (item.status is distinct from 'active' or item.device_id is distinct from device)) then
      return '{"success":false,"code":"VERIFY_PURCHASE"}';
    end if;
    if item.status='active' and item.device_id is not null and item.device_id<>device then
      return '{"success":false,"code":"DEVICE_IN_USE"}';
    end if;
    if item.status is distinct from 'active' or item.device_id is null then
      update public.license_tokens set status='active', device_id=device, activated_at=now()
        where token=item.token returning * into item;
    end if;
  elsif item.status is distinct from 'active' or item.device_id is distinct from device then
    return '{"success":false,"code":"INACTIVE"}';
  elsif operation='deactivate' then
    update public.license_tokens set status='inactive', device_id=null, activated_at=null
      where token=item.token returning * into item;
  end if;
  result := jsonb_build_object('token',item.token,'device_id',item.device_id,
    'activated_at',item.activated_at,'status',item.status);
  return jsonb_build_object('success',true,'data',result);
end;
$$;
revoke all on function public.license_operation(text,text,text,text) from public, anon, authenticated;
grant execute on function public.license_operation(text,text,text,text) to service_role;
commit;
