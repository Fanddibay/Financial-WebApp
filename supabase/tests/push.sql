-- Run only on an isolated test database after the push migration.
begin;
set local timezone to 'UTC';
do $$
declare
  owner text := repeat('a',64);
  settings jsonb := '{"endpoint":"https://web.push.apple.com/testtest1","keys":{},"zone":"Asia/Jakarta","locale":"id","frequency":"custom","time":"09:00","days":3}';
  simulated timestamptz := '2026-12-27 02:00:00Z';
  next_time timestamptz;
  attempt_id uuid;
  other_id uuid;
begin
  assert not has_schema_privilege('anon','fanplanner_push','usage');
  assert not has_function_privilege('authenticated','public.fp_push_init(text,jsonb)','execute');
  assert not has_function_privilege('anon','public.fp_push_claim(text)','execute');
  assert not has_function_privilege('anon','public.fp_push_save(text,bigint,jsonb)','execute');
  assert has_function_privilege('service_role','public.fp_push_finish(jsonb)','execute');
  begin
    perform public.fp_push_claim('not-the-secret');
    raise exception 'Unauthorized dispatch';
  exception when insufficient_privilege then null;
  end;

  assert fanplanner_push.next_due(simulated,'Asia/Jakarta','09:00','daily',1,null) = '2026-12-28 02:00Z';
  assert fanplanner_push.next_due(simulated,'Asia/Makassar','11:00','weekly',1,null) = '2026-12-28 03:00Z';
  assert fanplanner_push.next_due(simulated,'Asia/Jayapura','08:00','monthly',1,null) = '2026-12-31 23:00Z';
  assert fanplanner_push.next_due(simulated,'Asia/Jakarta','09:00','custom',3,'2026-12-27') = '2026-12-30 02:00Z';
  assert fanplanner_push.next_due(simulated,'Asia/Jakarta','09:00','custom',3,'2026-12-20') = '2026-12-29 02:00Z';
  assert fanplanner_push.next_due('2026-03-07 14:00Z','America/New_York','09:00','daily',1,'2026-03-07') = '2026-03-08 13:00Z';
  assert fanplanner_push.next_due('2026-11-01 06:30Z','America/New_York','01:30','daily',1,'2026-11-01') = '2026-11-02 06:30Z';

  perform public.fp_push_save(owner,1,settings);
  update fanplanner_push.devices set next_at=simulated where owner_hash=owner;
  perform public.fp_push_save(owner,2,settings || '{"locale":"en"}');
  assert not exists(select from fanplanner_push.take_due(simulated-interval '1 second'));
  select attempt into strict attempt_id from fanplanner_push.take_due(simulated);
  assert not exists(select from fanplanner_push.take_due(simulated));
  select next_at into next_time from fanplanner_push.devices where owner_hash=owner;
  assert next_time = simulated + interval '3 days';
  perform public.fp_push_save(owner,3,settings || '{"endpoint":"https://web.push.apple.com/testtest2"}');
  perform public.fp_push_finish(jsonb_build_array(jsonb_build_object('attempt',attempt_id,'status','expired')));
  assert (select next_at=next_time from fanplanner_push.devices where owner_hash=owner);
  select attempt into strict other_id from fanplanner_push.take_due(next_time);
  perform public.fp_push_finish(jsonb_build_array(jsonb_build_object('attempt',other_id,'status','expired')));
  assert (select endpoint is null and keys is null and next_at is null from fanplanner_push.devices where owner_hash=owner);
  perform public.fp_push_save(owner,4,settings);
  update fanplanner_push.devices set next_at=simulated, last_day=null where owner_hash=owner;
  assert not exists(select from fanplanner_push.take_due(simulated + interval '31 minutes'));
  assert (select next_at > simulated from fanplanner_push.devices where owner_hash=owner);
  perform public.fp_push_save(owner,6,null);
  assert public.fp_push_save(owner,5,settings) = '{"stale":true}'::jsonb;
  assert (public.fp_push_save(owner,6,null)->>'active')::boolean = false;
  assert not exists(select from fanplanner_push.take_due(simulated + interval '1 month'));
  assert (select count(*) from fanplanner_push.devices where owner_hash=owner) = 1;
end;
$$;
rollback;
