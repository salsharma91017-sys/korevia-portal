# Portal patch: Test missions

1. Run the migration FIRST in the Supabase SQL editor (portal project): `supabase/migrations/20261207000007_missions.sql`. It only adds new tables; nothing existing changes.
2. Unzip this patch over the portal repo, commit and push. Vercel deploys it. No new environment variables.
3. Sign in. A "Test missions" link is in the header. It will say "No missions have arrived yet" until step 4.
4. Deploy the Pathways patch (pathways-uat-missions-pack-upload.zip), then let CI run once. The missions and the Word checklist arrive on the Test missions page.

Who can tick checks: client (Dee) and tester logins. Owner and viewer can look.
