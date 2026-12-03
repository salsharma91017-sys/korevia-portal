"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, requireSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { latestPerCase, missionNote, planCheckAction, type PersonStatus } from "@/lib/missions";

/**
 * A tester presses Works or Problem on a mission check. The result is saved in the normal test results, one row for each
 * detailed case it covers (the same rows the Record my result form makes), with a note saying it came from the mission.
 */
export async function recordCheck(input: { checkId: string; status: string; notes: string; failedCases?: string[] }) {
  const s = await requireSession();
  if (!can.recordResult(s.role)) return { error: "Your login is not allowed to record results." };
  const id = z.string().regex(/^[MJ]\d\d-\d\d$/).safeParse(input.checkId);
  if (!id.success) return { error: "That check was not found." };

  const db = createAdminClient();
  const { data: check } = await db.from("mission_checks").select("id, covers").eq("id", id.data).maybeSingle();
  if (!check) return { error: "That check is no longer part of the missions. Please reload the page." };
  const covers = (check as { covers: string[] }).covers;
  const [{ data: cases }, { data: manual }] = await Promise.all([
    db.from("guide_cases").select("case_id, module_n").in("case_id", covers),
    db.from("manual_results").select("case_id, status, created_at").in("case_id", covers),
  ]);
  const moduleOf = new Map(((cases ?? []) as { case_id: string; module_n: number }[]).map((c) => [c.case_id, c.module_n]));
  const latest = latestPerCase((manual ?? []) as { case_id: string; status: PersonStatus; created_at: string }[]);

  const plan = planCheckAction({ status: input.status, notes: input.notes, failedCases: input.failedCases }, covers, new Set(moduleOf.keys()), latest);
  if (!plan.ok) return { error: plan.error };

  const rows = plan.cases.map((case_id) => ({
    module_n: moduleOf.get(case_id)!, case_id, status: plan.status, notes: missionNote(id.data, plan.notes),
    screenshot_paths: [] as string[], tester_id: s.userId, tester_name: s.name,
  }));
  const { error } = await db.from("manual_results").insert(rows);
  if (error) return { error: "Could not save the result. Please try again." };
  for (const n of new Set(rows.map((r) => r.module_n))) revalidatePath(`/modules/${n}`);
  revalidatePath("/journeys");
  return { ok: true as const, saved: rows.length };
}
