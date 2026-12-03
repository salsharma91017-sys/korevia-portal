// Test missions: the pure rules (no database, no server-only code), so they can be tested on their own.
// A mission keeps no results of its own. A check is judged by the detailed test cases it covers, using the normal
// test results (manual_results): the newest result a person recorded for each case.
import { createHash } from "node:crypto";

export type MissionRow = {
  id: string; title: string; module_n: number; journey: boolean; goal: string; sign_in_as: string; time_text: string; sort: number; updated_at: string;
};
export type CheckRow = {
  id: string; mission_id: string; title: string; sort: number; try_text: string; look_for: string; covers: string[];
  auto: "pass" | "fail" | "partial" | null; content_hash: string; updated_at: string;
};
export type PersonStatus = "pass" | "fail";

/** A short fingerprint of what a tester reads (kept so the Pathways side can tell when wording changed). */
export function checkHash(c: { title: string; tryText: string; lookFor: string; covers: string[] }): string {
  return createHash("sha1").update(JSON.stringify([c.title.trim(), c.tryText.trim(), c.lookFor.trim(), [...c.covers].sort()])).digest("hex").slice(0, 16);
}

/** The newest person result for each case (rows may come in any order). */
export function latestPerCase<T extends { case_id: string; status: PersonStatus; created_at: string }>(rows: T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) {
    const have = out.get(r.case_id);
    if (!have || r.created_at > have.created_at) out.set(r.case_id, r);
  }
  return out;
}

export type CheckState = "done" | "problem" | "partial" | "todo";
export type CheckProgress = { state: CheckState; total: number; passed: number; failed: number; untested: string[]; unknown: string[] };

/**
 * How far a check is. `known` is the set of case ids the portal has published (a covered case it does not know yet is
 * set aside, not counted). done: every known covered case's newest result is a pass. problem: any is a fail.
 */
export function checkProgress(covers: string[], known: Set<string>, latest: Map<string, { status: PersonStatus }>): CheckProgress {
  const ids = covers.filter((c) => known.has(c));
  const unknown = covers.filter((c) => !known.has(c));
  const passed = ids.filter((c) => latest.get(c)?.status === "pass").length;
  const failed = ids.filter((c) => latest.get(c)?.status === "fail").length;
  const untested = ids.filter((c) => !latest.has(c));
  const state: CheckState = failed > 0 ? "problem" : ids.length > 0 && passed === ids.length ? "done" : passed > 0 ? "partial" : "todo";
  return { state, total: ids.length, passed, failed, untested, unknown };
}

export type MissionProgress = { total: number; done: number; problems: number };

export function missionProgress(checks: CheckProgress[]): MissionProgress {
  return { total: checks.length, done: checks.filter((c) => c.state === "done").length, problems: checks.filter((c) => c.state === "problem").length };
}

export type MissionStatus = "not_started" | "in_progress" | "needs_attention" | "complete";

export function missionStatus(checks: CheckProgress[]): MissionStatus {
  const p = missionProgress(checks);
  if (p.problems > 0) return "needs_attention";
  if (p.total > 0 && p.done === p.total) return "complete";
  if (checks.some((c) => c.state === "done" || c.state === "partial")) return "in_progress";
  return "not_started";
}

export const MISSION_STATUS_LABEL: Record<MissionStatus, string> = {
  not_started: "Not started", in_progress: "In progress", needs_attention: "Needs attention", complete: "Complete",
};

/** Journeys last; module missions in order. */
export function sortMissions<T extends { module_n: number; journey: boolean; sort: number; id: string }>(missions: T[]): T[] {
  return missions.slice().sort((a, b) => Number(a.journey) - Number(b.journey) || a.sort - b.sort || a.id.localeCompare(b.id));
}

/** Where to read one case: the module's Test tab, with that case open, jumping to it. */
export function caseHref(caseModule: number | undefined, caseId: string): string | null {
  return caseModule && caseModule >= 1 ? `/modules/${caseModule}?tab=test&case=${caseId}#${caseId}` : null;
}

export const AUTO_LABEL: Record<string, string> = {
  pass: "Automatic tests passed", fail: "An automatic test failed", partial: "Partly automatic",
};

/** Which cases a Works press should record: every covered case the portal knows that does not already have a newest pass. */
export function worksTargets(covers: string[], known: Set<string>, latest: Map<string, { status: PersonStatus }>): string[] {
  return covers.filter((c) => known.has(c) && latest.get(c)?.status !== "pass");
}

export type CheckAction =
  | { ok: true; status: PersonStatus; cases: string[]; notes: string | null }
  | { ok: false; error: string };

/** What the tester pressed, ready to save, or the reason it cannot be. */
export function planCheckAction(input: { status: unknown; notes: unknown; failedCases: unknown }, covers: string[], known: Set<string>, latest: Map<string, { status: PersonStatus }>): CheckAction {
  const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 1800) : "";
  if (input.status === "works") {
    const cases = worksTargets(covers, known, latest);
    return cases.length === 0 ? { ok: false, error: "Every case in this check already has a pass recorded." } : { ok: true, status: "pass", cases, notes: notes || null };
  }
  if (input.status === "problem") {
    const asked = Array.isArray(input.failedCases) ? input.failedCases.filter((c): c is string => typeof c === "string") : [];
    const cases = [...new Set(asked)].filter((c) => covers.includes(c) && known.has(c));
    if (cases.length === 0) return { ok: false, error: "Choose which case had the problem." };
    if (notes.length < 5) return { ok: false, error: "Please say what went wrong when you report a problem." };
    return { ok: true, status: "fail", cases, notes };
  }
  return { ok: false, error: "Choose Works or Problem." };
}

/** The note saved with each result, so it can be traced back to the mission check. */
export const missionNote = (checkId: string, notes: string | null) => `From mission check ${checkId}.${notes ? ` ${notes}` : ""}`.slice(0, 2000);
