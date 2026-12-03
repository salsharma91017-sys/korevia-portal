\set ON_ERROR_STOP on
do $$
declare v_viewer uuid; v_n integer;
begin
  select id into v_viewer from public.profiles where email = 'viewer@example.test';

  insert into public.missions (id, title, module_n, journey, goal, sort) values ('M06', 'Participants', 2, false, 'Goal', 6), ('J01', 'Journey', 0, true, 'Goal', 15);
  insert into public.mission_checks (id, mission_id, title, sort, try_text, look_for, covers, content_hash) values ('M06-01', 'M06', 'Add', 1, 'Try', 'Look', array['F16-01'], 'h1');
  insert into public.portal_files (key, path) values ('missions_pack', 'missions/Pathways-Test-Missions.docx');

  -- bad ids are refused
  begin insert into public.missions (id, title, module_n, goal) values ('X1', 't', 1, 'g'); raise exception 'bad mission id accepted';
  exception when check_violation then null; end;
  begin insert into public.mission_checks (id, mission_id, title, try_text, look_for, content_hash) values ('M6-1', 'M06', 't', 'a', 'b', 'h'); raise exception 'bad check id accepted';
  exception when check_violation then null; end;

  -- missions keep no results of their own: the normal test results are used
  if to_regclass('public.mission_results') is not null then raise exception 'missions must not keep their own results table'; end if;

  -- a signed-in portal user can read, but not write
  perform set_config('request.jwt.claims', json_build_object('sub', v_viewer)::text, true);
  set local role authenticated;
  select count(*) into v_n from public.missions;
  if v_n <> 2 then raise exception 'portal user should see 2 missions, saw %', v_n; end if;
  select count(*) into v_n from public.portal_files;
  if v_n <> 1 then raise exception 'portal user should see the checklist link'; end if;
  begin update public.missions set title = 'x'; raise exception 'portal user must not edit missions';
  exception when insufficient_privilege then null; end;
  begin insert into public.mission_checks (id, mission_id, title, try_text, look_for, content_hash) values ('M06-02', 'M06', 't', 'a', 'b', 'h'); raise exception 'portal user must not add checks';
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

  -- removing a mission removes its checks
  delete from public.missions where id = 'M06';
  select count(*) into v_n from public.mission_checks;
  if v_n <> 0 then raise exception 'checks should go with their mission'; end if;
end $$;

select 'ALL PORTAL MISSIONS TESTS PASSED';
