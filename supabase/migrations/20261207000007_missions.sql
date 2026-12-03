-- Test missions: short, goal-based checks for testers, on top of the detailed test guides (which are not changed).
-- The Pathways build sends the missions on every CI run (/api/ingest/missions). Testers record one result per check.
--   * missions: one per workspace (M01 to M14) plus the end-to-end journeys (J01 to J03). module_n is 0 for a journey.
--   * mission_checks: the checks in a mission. content_hash changes when the wording changes, so an older result can be flagged for retest.
--   * mission_results: what a person recorded (works or problem, with a note). Never edited or deleted. The newest one for a check counts.
--   * portal_files: where the latest Word checklist is kept.
-- Reads go through row level security (any portal user). Writes are made by the app server after it has checked the role.

create table public.missions (
  id           text primary key check (id ~ '^[MJ][0-9]{2}$'),
  title        text not null check (char_length(title) between 1 and 200),
  module_n     integer not null check (module_n between 0 and 18),
  journey      boolean not null default false,
  goal         text not null check (char_length(goal) <= 1000),
  sign_in_as   text not null default '' check (char_length(sign_in_as) <= 500),
  time_text    text not null default '' check (char_length(time_text) <= 100),
  sort         integer not null default 0,
  updated_at   timestamptz not null default now()
);

create table public.mission_checks (
  id            text primary key check (id ~ '^[MJ][0-9]{2}-[0-9]{2}$'),
  mission_id    text not null references public.missions (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 300),
  sort          integer not null default 0,
  try_text      text not null check (char_length(try_text) <= 4000),
  look_for      text not null check (char_length(look_for) <= 4000),
  covers        text[] not null default '{}',
  auto          text check (auto in ('pass', 'fail', 'partial')),
  content_hash  text not null,
  updated_at    timestamptz not null default now()
);
create index mission_checks_mission_idx on public.mission_checks (mission_id, sort);

create table public.mission_results (
  id            uuid primary key default gen_random_uuid(),
  check_id      text not null,
  status        text not null check (status in ('works', 'problem')),
  notes         text check (char_length(notes) <= 2000),
  content_hash  text not null,
  tester_id     uuid references public.profiles (id),
  tester_name   text not null,
  created_at    timestamptz not null default now(),
  constraint mission_problem_needs_note check (status = 'works' or char_length(btrim(coalesce(notes, ''))) >= 5)
);
create index mission_results_check_idx on public.mission_results (check_id, created_at desc);

create trigger mission_results_append_only before update or delete on public.mission_results for each row execute function public.portal_block_changes();

create table public.portal_files (
  key         text primary key,
  path        text not null,
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['missions', 'mission_checks', 'mission_results', 'portal_files']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.portal_is_user())', t || '_read', t);
  end loop;
end $$;
