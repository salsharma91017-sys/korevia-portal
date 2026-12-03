// Test missions: the pure rules (no database, no server-only code), so they can be tested on their own.
import { createHash } from "node:crypto";

export type MissionRow = {
  id: string; title: string; module_n: number; journey: boolean; goal: string; sign_in_as: string; time_text: string; sort: number; updated_at: string;
};
export type CheckRow = {
  id: string; mission_id: string; title: string; sort: number; try_text: string; look_for: string; covers: string[];
  auto: "pass" | "fail" | "partial" | null; content_hash: string; updated_at: string;
};
export type MissionResultRow = {
  id: string; check_id: string; status: "works" | "problem"; notes: string | null; content_hash: string; tester_name: string; created_at: string;
};

/** A short fingerprint of what a tester reads. When it changes, an older result no longer proves the new wording. */
export function checkHash(c: { title: string; tryText: string; lookFor: string; covers: string[] }): string {
  return createHash("sha1").update(JSON.stringify([c.title.trim(), c.tryText.trim(), c.lookFor.trim(), [...c.covers].sort()])).digest("hex").slice(0, 16);
}

/** The newest result for each check (rows may come in any order). */
export function latestByCheck(results: MissionResultRow[]): Map<string, MissionResultRow> {
  const out = new Map<string, MissionResultRow>();
  for (const r of results) {
    const have = out.get(r.check_id);
    if (!have || r.created_at > have.created_at) out.set(r.check_id, r);
  }
  return out;
}

export type CheckState = "todo" | "works" | "problem" | "retest";

/** todo: nothing recorded. works or problem: the newest result, recorded against the wording as it is now. retest: a result exists but the wording changed since. */
export function checkState(check: Pick<CheckRow, "content_hash">, latest: Pick<MissionResultRow, "status" | "content_hash"> | undefined): CheckState {
  if (!latest) return "todo";
  if (latest.content_hash !== check.content_hash) return "retest";
  return latest.status;
}

export type Progress = { total: number; done: number; problems: number; retest: number };

export function progress(checks: CheckRow[], latest: Map<string, MissionResultRow>): Progress {
  const p: Progress = { total: checks.length, done: 0, problems: 0, retest: 0 };
  for (const c of checks) {
    const s = checkState(c, latest.get(c.id));
    if (s === "works" || s === "problem") p.done++;
    if (s === "problem") p.problems++;
    if (s === "retest") p.retest++;
  }
  return p;
}

export type MissionStatus = "not_started" | "in_progress" | "needs_attention" | "complete";

/** Problems come first, then finished, then started. Checks that need a retest keep a mission from being complete. */
export function missionStatus(p: Progress): MissionStatus {
  if (p.problems > 0) return "needs_attention";
  if (p.total > 0 && p.done === p.total) return "complete";
  if (p.done > 0 || p.retest > 0) return "in_progress";
  return "not_started";
}

export const MISSION_STATUS_LABEL: Record<MissionStatus, string> = {
  not_started: "Not started", in_progress: "In progress", needs_attention: "Needs attention", complete: "Complete",
};

export type Group<T> = { key: string; module_n: number; missions: T[] };

/** Missions in module order, with the journeys last. */
export function groupMissions<T extends { module_n: number; journey: boolean; sort: number; id: string }>(missions: T[]): Group<T>[] {
  const by = new Map<number, T[]>();
  for (const m of missions) {
    const key = m.journey ? 0 : m.module_n;
    by.set(key, [...(by.get(key) ?? []), m]);
  }
  const keys = [...by.keys()].filter((k) => k !== 0).sort((a, b) => a - b);
  if (by.has(0)) keys.push(0);
  return keys.map((k) => ({
    key: k === 0 ? "journeys" : `module-${k}`, module_n: k,
    missions: (by.get(k) ?? []).slice().sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id)),
  }));
}

/** Where to read the detailed steps for a case: its own module's Test guide tab, with that guide open, jumping to the case. */
export function caseHref(caseModule: number | undefined, caseId: string): string | null {
  return caseModule && caseModule >= 1 ? `/modules/${caseModule}?tab=guide&open=${caseId.slice(0, 3)}#${caseId}` : null;
}

export const AUTO_LABEL: Record<string, string> = {
  pass: "Automatic tests passed", fail: "An automatic test failed", partial: "Partly automatic",
};

/** What the tester typed, ready to save, or the reason it cannot be. */
export function cleanResult(input: { status: unknown; notes: unknown }): { ok: true; status: "works" | "problem"; notes: string | null } | { ok: false; error: string } {
  if (input.status !== "works" && input.status !== "problem") return { ok: false, error: "Choose Works or Problem." };
  const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 2000) : "";
  if (input.status === "problem" && notes.length < 5) return { ok: false, error: "Please say what went wrong when you report a problem." };
  return { ok: true, status: input.status, notes: notes || null };
}
