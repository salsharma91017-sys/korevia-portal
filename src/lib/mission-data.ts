import "server-only";
import { createClient } from "@/lib/supabase/server";
import { latestPerCase, sortMissions, type CheckRow, type MissionRow, type PersonStatus } from "@/lib/missions";

export type CaseInfo = { case_id: string; module_n: number; title: string };

/** The missions for one module (or the cross-module journeys), their checks, and what the normal test results say about the cases they cover. */
export async function loadMissions(scope: { moduleN: number } | { journeys: true }) {
  const supabase = await createClient();
  const base = supabase.from("missions").select("*");
  const { data: mrows } = await ("moduleN" in scope ? base.eq("module_n", scope.moduleN).eq("journey", false) : base.eq("journey", true));
  const missions = sortMissions((mrows ?? []) as MissionRow[]);
  const ids = missions.map((m) => m.id);
  const { data: crows } = ids.length ? await supabase.from("mission_checks").select("*").in("mission_id", ids).order("sort") : { data: [] };
  const checks = (crows ?? []) as CheckRow[];
  const covered = [...new Set(checks.flatMap((c) => c.covers))];
  const [cases, manual, file] = await Promise.all([
    covered.length ? supabase.from("guide_cases").select("case_id, module_n, title").in("case_id", covered) : Promise.resolve({ data: [] }),
    covered.length ? supabase.from("manual_results").select("case_id, status, created_at").in("case_id", covered) : Promise.resolve({ data: [] }),
    supabase.from("portal_files").select("path").eq("key", "missions_pack").maybeSingle(),
  ]);
  const caseMap = new Map(((cases.data ?? []) as CaseInfo[]).map((c) => [c.case_id, c]));
  const latest = latestPerCase((manual.data ?? []) as { case_id: string; status: PersonStatus; created_at: string }[]);
  return { missions, checks, cases: caseMap, known: new Set(caseMap.keys()), latest, packPath: (file.data as { path: string } | null)?.path ?? null };
}

export type MissionData = Awaited<ReturnType<typeof loadMissions>>;
