-- Run on a disposable database after migrations. No real tokens or accounts.
begin;
set local role authenticated;
set local request.jwt.claims = '{"app_metadata":{"role":"admin"},"email":"admin@example.test"}';
insert into public.license_tokens(token,status) values ('fp-demo-admin','inactive');
do $$ begin
  update public.license_tokens set status='active' where token='fp-demo-admin';
  if not found then raise exception 'admin update'; end if;
  update public.license_tokens set status='inactive' where token='fp-demo-admin';
  if not exists(select 1 from public.audit_logs where license_token='…dmin') then raise exception 'audit'; end if;
end $$;
set local request.jwt.claims = '{"user_metadata":{"role":"admin"}}';
do $$ begin
  if exists(select 1 from public.license_tokens) or exists(select 1 from public.audit_logs) then raise exception 'visibility'; end if;
  update public.license_tokens set status='disabled' where token='fp-demo-admin';
  if found then raise exception 'unexpected non-admin update'; end if;
  if has_table_privilege('anon','public.license_tokens','select') or
     has_table_privilege('authenticated','public.audit_logs','insert') or
     has_function_privilege('authenticated','public.license_operation(text,text,text,text)','execute') then raise exception 'grant'; end if;
  begin
    insert into public.license_tokens(token) values ('fp-demo-rejected');
    raise exception 'write';
  exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
do $$ begin
  if public.license_operation('activate','fp-demo-unknown','a')->>'code' <> 'VERIFY_PURCHASE' then raise exception 'unknown'; end if;
  if public.license_operation('activate','FPDEMOADMIN','a')->>'success' <> 'true' then raise exception 'manual'; end if;
  if public.license_operation('activate','fp-demo-admin','b')->>'code' <> 'DEVICE_IN_USE' then raise exception 'device'; end if;
  if public.license_operation('deactivate','fp-demo-admin','a')->>'success'<>'true' then raise exception 'deactivate'; end if;
  perform public.license_operation('register','fp-demo-lemon',null,'123');
  perform public.license_operation('activate','fp-demo-lemon','a');
  perform public.license_operation('register','fp-demo-lemon',null,'123');
  if public.license_operation('check','fp-demo-lemon','a')->>'success'<>'true' then raise exception 'duplicate event'; end if;
  perform public.license_operation('revoke_order',null,null,'123');
  perform public.license_operation('register','fp-demo-lemon',null,'123');
  if public.license_operation('activate','fp-demo-lemon','a')->>'code'<>'INACTIVE' then raise exception 'refund'; end if;
  perform public.license_operation('revoke_order',null,null,'124');
  perform public.license_operation('register','fp-demo-late',null,'124');
  if public.license_operation('activate','fp-demo-late','a')->>'code' is distinct from 'INACTIVE' then
    raise exception 'late delivery after refund';
  end if;
  if public.license_operation('check','fp-demo-unknown','a')->>'success' is distinct from 'false' then
    raise exception 'unknown check';
  end if;
end $$;
rollback;
