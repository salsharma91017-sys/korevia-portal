-- Missions no longer keep their own results; they read and write the normal test results (manual_results).
-- If an earlier version of migration 7 created mission_results, remove it. Nothing is lost: it was never used
-- for the Module 1 results the testers recorded. Safe to run whether or not that table exists.
drop table if exists public.mission_results;
