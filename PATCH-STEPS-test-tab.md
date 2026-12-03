# Portal patch: one Test tab (goals + steps + results together)

This replaces the earlier "Test missions" portal patch. Use this one only.

1. Run these two in the Supabase SQL editor (portal project), in order. Both are safe to run again, and nothing is lost:
   - `supabase/migrations/20261207000007_missions.sql`
   - `supabase/migrations/20261207000008_missions_use_test_results.sql`
2. Unzip over the portal repo.
3. DELETE these old files from the repo (the new code replaces them):
   - `src/app/missions/page.tsx`
   - `src/app/missions/[id]/page.tsx`
   - `src/app/missions/[id]/actions.ts`
   - `src/app/modules/[n]/tabs/GuideTab.tsx`
   - `src/app/modules/[n]/tabs/ResultsTab.tsx`
   - `src/components/MissionPill.tsx`
4. Commit and push. Vercel deploys it. No new environment variables.
5. Check: open Module 1. There is one "Test" tab (the old Test guide and Results tabs are gone). Dee's team's 23 recorded results show on their cases. Goals appear at the top after the Pathways patch runs once.

Who can record: owner, client and tester (same as before).
