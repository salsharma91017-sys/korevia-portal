# Portal fix: deployment error after the Test tab patch

The old missions pages from my first attempt were still in the repo and no longer compile. These three files replace them
(they simply send old links to the Journeys page), so the deploy works whether or not you deleted the old files.

1. Unzip over the portal repo (overwrites src/app/missions/page.tsx, src/app/missions/[id]/page.tsx, src/app/missions/[id]/actions.ts).
2. Commit and push.

You can still delete GuideTab.tsx, ResultsTab.tsx and MissionPill.tsx if they are in the repo; they are unused but harmless.
