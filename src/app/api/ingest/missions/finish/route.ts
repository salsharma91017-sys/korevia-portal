import { NextResponse } from "next/server";
import { checkIngestToken } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKET } from "@/lib/storage";

export const runtime = "nodejs";

const PATH = "missions/Pathways-Test-Missions.docx";

/** Step 2 of the missions push: the Word checklist was uploaded, so testers may download it. */
export async function POST(request: Request) {
  const denied = checkIngestToken(request);
  if (denied) return denied;
  const db = createAdminClient();
  const { data: files, error } = await db.storage.from(BUCKET).list("missions", { search: "Pathways-Test-Missions.docx" });
  if (error) return NextResponse.json({ error: "Could not check the upload", detail: error.message }, { status: 500 });
  if (!(files ?? []).some((f) => f.name === "Pathways-Test-Missions.docx")) return NextResponse.json({ error: "The checklist is not in storage yet." }, { status: 400 });
  const { error: e2 } = await db.from("portal_files").upsert({ key: "missions_pack", path: PATH, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (e2) return NextResponse.json({ error: "Could not save the checklist link", detail: e2.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
