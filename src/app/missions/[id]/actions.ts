"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, requireSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanResult } from "@/lib/missions";

/** A tester ticks one check: Works, or Problem with a note. The result is saved against the wording of the check as it is now. */
export async function recordCheck(input: { checkId: string; status: string; notes: string }) {
  const s = await requireSession();
  if (!can.recordCheck(s.role)) return { error: "Your login can look at the missions but not record results." };
  const id = z.string().regex(/^[MJ]\d\d-\d\d$/).safeParse(input.checkId);
  if (!id.success) return { error: "That check was not found." };
  const clean = cleanResult({ status: input.status, notes: input.notes });
  if (!clean.ok) return { error: clean.error };

  const db = createAdminClient();
  const { data: check } = await db.from("mission_checks").select("id, mission_id, content_hash").eq("id", id.data).maybeSingle();
  if (!check) return { error: "That check is no longer part of the missions. Please reload the page." };
  const c = check as { id: string; mission_id: string; content_hash: string };
  const { error } = await db.from("mission_results").insert({
    check_id: c.id, status: clean.status, notes: clean.notes, content_hash: c.content_hash, tester_id: s.userId, tester_name: s.name,
  });
  if (error) return { error: "Could not save the result. Please try again." };
  revalidatePath(`/missions/${c.mission_id}`);
  revalidatePath("/missions");
  return { ok: true as const };
}
