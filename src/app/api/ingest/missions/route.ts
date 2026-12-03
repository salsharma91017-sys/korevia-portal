import { NextResponse } from "next/server";
import { z } from "zod";
import { checkIngestToken } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { BUCKET } from "@/lib/storage";
import { checkHash } from "@/lib/missions";

export const runtime = "nodejs";

const PACK_PATH = "missions/Pathways-Test-Missions.docx";

const bundle = z.object({
  commit: z.string().min(7).max(64),
  branch: z.string().max(200).optional(),
  runUrl: z.string().url().max(500).optional(),
  pack: z.boolean().optional(),
  missions: z.array(z.object({
    mission: z.string().regex(/^[MJ]\d\d$/),
    title: z.string().min(1).max(200),
    module: z.number().int().min(0).max(18),
    journey: z.boolean(),
    goal: z.string().min(1).max(1000),
    signInAs: z.string().max(500).default(""),
    time: z.string().max(100).default(""),
    sort: z.number().int(),
    checks: z.array(z.object({
      id: z.string().regex(/^[MJ]\d\d-\d\d$/),
      title: z.string().min(1).max(300),
      sort: z.number().int(),
      tryText: z.string().min(1).max(4000),
      lookFor: z.string().min(1).max(4000),
      covers: z.array(z.string().regex(/^F\d\d-\d\d$/)).max(20),
      auto: z.enum(["pass", "fail", "partial"]).nullable().optional(),
    })).min(1).max(30),
  })).min(1).max(60),
});



/**
 * One CI push of every test mission. The latest push wins: missions and checks that are no longer sent are removed.
 * Results people recorded are never touched. A check whose wording changed keeps its results, flagged for retest.
 */
export async function POST(request: Request) {
  const denied = checkIngestToken(request);
  if (denied) return denied;

  const parsed = bundle.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid bundle", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  const b = parsed.data;
  const db = createAdminClient();

  const { data: oldChecks, error: readError } = await db.from("mission_checks").select("id, content_hash");
  if (readError) {
    return NextResponse.json({ error: "The portal could not read the missions. Run migration 20261207000007_missions.sql in the portal's Supabase project.", detail: readError.message, code: readError.code }, { status: 500 });
  }
  const before = new Map(((oldChecks ?? []) as { id: string; content_hash: string }[]).map((c) => [c.id, c.content_hash]));

  const now = new Date().toISOString();
  const { error: me } = await db.from("missions").upsert(
    b.missions.map((m) => ({ id: m.mission, title: m.title, module_n: m.module, journey: m.journey, goal: m.goal, sign_in_as: m.signInAs, time_text: m.time, sort: m.sort, updated_at: now })),
    { onConflict: "id" },
  );
  if (me) return NextResponse.json({ error: "Could not save the missions", detail: me.message }, { status: 500 });

  let checks = 0;
  let reworded = 0;
  for (const m of b.missions) {
    const rows = m.checks.map((c) => {
      const content_hash = checkHash({ title: c.title, tryText: c.tryText, lookFor: c.lookFor, covers: c.covers });
      if (before.has(c.id) && before.get(c.id) !== content_hash) reworded++;
      return { id: c.id, mission_id: m.mission, title: c.title, sort: c.sort, try_text: c.tryText, look_for: c.lookFor, covers: c.covers, auto: c.auto ?? null, content_hash, updated_at: now };
    });
    const { error } = await db.from("mission_checks").upsert(rows, { onConflict: "id" });
    if (error) return NextResponse.json({ error: "Could not save the checks", detail: error.message }, { status: 500 });
    checks += rows.length;
    await db.from("mission_checks").delete().eq("mission_id", m.mission).not("id", "in", `(${rows.map((r) => r.id).join(",")})`);
  }
  await db.from("missions").delete().not("id", "in", `(${b.missions.map((m) => m.mission).join(",")})`);

  let pack: { path: string; token: string } | null = null;
  if (b.pack) {
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(PACK_PATH, { upsert: true });
    if (error || !data) return NextResponse.json({ error: "Could not prepare the checklist upload" }, { status: 500 });
    pack = { path: PACK_PATH, token: data.token };
  }
  const env = publicEnv();
  return NextResponse.json({
    ok: true, missions: b.missions.length, checks,
    note: reworded > 0 ? `${reworded} check${reworded === 1 ? "" : "s"} reworded, flagged for retest` : undefined,
    uploadBase: `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/`,
    apiKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    pack,
  });
}
