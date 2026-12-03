-- Test missions: short, goal-based checks for testers, shown at the top of each module's Test tab.
-- The Pathways build sends the missions on every CI run (/api/ingest/missions). A mission does NOT keep results of its own:
-- a check is done when the detailed test cases it covers have been passed by a person (manual_results, the same results
-- the Test tab has always used). Pressing Works on a check records passes for those cases.
--   * missions: one per workspace (M01 to M14) plus the end-to-end journeys (J01 to J03). module_n is 0 for a journey.
--   * mission_checks: the checks in a mission, each naming the cases it covers.
--   * portal_files: where the latest Word checklist is kept.
-- Reads go through row level security (any portal user). Writes are made by the app server after it has checked the role.
-- Safe to run more than once.

create table if not exists public.missions (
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

create table if not exists public.mission_checks (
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
create index if not exists mission_checks_mission_idx on public.mission_checks (mission_id, sort);

create table if not exists public.portal_files (
  key         text primary key,
  path        text not null,
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['missions', 'mission_checks', 'portal_files']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.portal_is_user())', t || '_read', t);
  end loop;
end $$;
