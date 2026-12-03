import "server-only";
import { createClient } from "@/lib/supabase/server";
import { latestByCheck, type CheckRow, type MissionResultRow, type MissionRow } from "@/lib/missions";

/** Every mission with its checks and the newest result for each check, plus the module names. */
export async function listMissions() {
  const supabase = await createClient();
  const [missions, checks, results, modules, file] = await Promise.all([
    supabase.from("missions").select("*").order("sort"),
    supabase.from("mission_checks").select("*").order("sort"),
    supabase.from("mission_results").select("*").order("created_at", { ascending: false }),
    supabase.from("modules").select("n, name").order("n"),
    supabase.from("portal_files").select("path").eq("key", "missions_pack").maybeSingle(),
  ]);
  return {
    missions: (missions.data ?? []) as MissionRow[],
    checks: (checks.data ?? []) as CheckRow[],
    latest: latestByCheck((results.data ?? []) as MissionResultRow[]),
    moduleNames: new Map(((modules.data ?? []) as { n: number; name: string }[]).map((m) => [m.n, m.name])),
    packPath: (file.data as { path: string } | null)?.path ?? null,
  };
}

/** One mission: its checks, every result recorded for them (newest first), and the detailed cases they cover. */
export async function missionDetail(id: string) {
  const supabase = await createClient();
  const { data: mission } = await supabase.from("missions").select("*").eq("id", id).maybeSingle();
  if (!mission) return null;
  const { data: checkRows } = await supabase.from("mission_checks").select("*").eq("mission_id", id).order("sort");
  const checks = (checkRows ?? []) as CheckRow[];
  const ids = checks.map((c) => c.id);
  const covered = [...new Set(checks.flatMap((c) => c.covers))];
  const [results, cases, file] = await Promise.all([
    ids.length ? supabase.from("mission_results").select("*").in("check_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    covered.length ? supabase.from("guide_cases").select("case_id, module_n, title").in("case_id", covered) : Promise.resolve({ data: [] }),
    supabase.from("portal_files").select("path").eq("key", "missions_pack").maybeSingle(),
  ]);
  return {
    mission: mission as MissionRow,
    checks,
    results: (results.data ?? []) as MissionResultRow[],
    cases: new Map(((cases.data ?? []) as { case_id: string; module_n: number; title: string }[]).map((c) => [c.case_id, c])),
    packPath: (file.data as { path: string } | null)?.path ?? null,
  };
}
