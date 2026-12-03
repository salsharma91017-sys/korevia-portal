\set ON_ERROR_STOP on
do $$
declare v_viewer uuid; v_client uuid; v_n integer; v_msg text;
begin
  select id into v_viewer from public.profiles where email = 'viewer@example.test';
  insert into auth.users (email) values ('missions.client@example.test') returning id into v_client;
  update public.profiles set role = 'client', full_name = 'Dee Test' where id = v_client;

  insert into public.missions (id, title, module_n, journey, goal, sort) values ('M06', 'Participants', 2, false, 'Goal', 6), ('J01', 'Journey', 0, true, 'Goal', 15);
  insert into public.mission_checks (id, mission_id, title, sort, try_text, look_for, covers, content_hash) values ('M06-01', 'M06', 'Add', 1, 'Try', 'Look', array['F16-01'], 'h1');

  -- bad ids are refused
  begin insert into public.missions (id, title, module_n, goal) values ('X1', 't', 1, 'g'); raise exception 'bad mission id accepted';
  exception when check_violation then null; end;
  begin insert into public.mission_checks (id, mission_id, title, try_text, look_for, content_hash) values ('M6-1', 'M06', 't', 'a', 'b', 'h'); raise exception 'bad check id accepted';
  exception when check_violation then null; end;

  -- a problem needs a note of at least five characters
  begin insert into public.mission_results (check_id, status, notes, content_hash, tester_id, tester_name) values ('M06-01', 'problem', 'no', 'h1', v_client, 'Dee Test'); raise exception 'problem without note accepted';
  exception when check_violation then null; end;
  insert into public.mission_results (check_id, status, notes, content_hash, tester_id, tester_name) values ('M06-01', 'problem', 'The tag still says Priority', 'h1', v_client, 'Dee Test');
  insert into public.mission_results (check_id, status, content_hash, tester_id, tester_name) values ('M06-01', 'works', 'h1', v_client, 'Dee Test');

  -- results are never edited or deleted
  begin update public.mission_results set notes = 'x'; raise exception 'update must fail';
  exception when others then get stacked diagnostics v_msg = message_text; if v_msg <> 'append_only' then raise; end if; end;
  begin delete from public.mission_results; raise exception 'delete must fail';
  exception when others then get stacked diagnostics v_msg = message_text; if v_msg <> 'append_only' then raise; end if; end;

  -- a signed-in portal user can read, but not write
  perform set_config('request.jwt.claims', json_build_object('sub', v_viewer)::text, true);
  set local role authenticated;
  select count(*) into v_n from public.missions;
  if v_n <> 2 then raise exception 'portal user should see 2 missions, saw %', v_n; end if;
  select count(*) into v_n from public.mission_results;
  if v_n <> 2 then raise exception 'portal user should see 2 results, saw %', v_n; end if;
  begin insert into public.mission_results (check_id, status, content_hash, tester_name) values ('M06-01', 'works', 'h1', 'x'); raise exception 'portal user must not write results';
  exception when insufficient_privilege then null; end;
  begin update public.missions set title = 'x'; raise exception 'portal user must not edit missions';
  exception when insufficient_privilege then null; end;
  reset role;

  -- anonymous callers and strangers see nothing
  set local role anon;
  begin perform count(*) from public.missions; raise exception 'anonymous must not read';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid())::text, true);
  set local role authenticated;
  select count(*) into v_n from public.missions;
  if v_n <> 0 then raise exception 'stranger should see 0 missions, saw %', v_n; end if;
  reset role;

  -- removing a mission removes its checks, and the people's results stay
  delete from public.missions where id = 'M06';
  select count(*) into v_n from public.mission_checks;
  if v_n <> 0 then raise exception 'checks should go with their mission'; end if;
  select count(*) into v_n from public.mission_results;
  if v_n <> 2 then raise exception 'results must stay'; end if;
end $$;

select 'ALL PORTAL MISSIONS TESTS PASSED';
