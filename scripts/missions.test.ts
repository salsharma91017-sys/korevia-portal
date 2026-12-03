import test from "node:test";
import assert from "node:assert/strict";
import { checkHash, latestByCheck, checkState, progress, missionStatus, groupMissions, caseHref, cleanResult, type CheckRow, type MissionResultRow } from "../src/lib/missions.ts";

const check = (id: string, hash = "h1"): CheckRow => ({ id, mission_id: id.slice(0, 3), title: "t", sort: 1, try_text: "a", look_for: "b", covers: ["F01-01"], auto: null, content_hash: hash, updated_at: "" });
const res = (check_id: string, status: "works" | "problem", created_at: string, content_hash = "h1"): MissionResultRow => ({ id: check_id + created_at, check_id, status, notes: null, content_hash, tester_name: "Dee", created_at });

test("the fingerprint changes when the wording or the covered cases change, not when only the order or spacing does", () => {
  const a = checkHash({ title: "Add", tryText: "Do it", lookFor: "See it", covers: ["F16-01", "F16-02"] });
  assert.equal(a, checkHash({ title: " Add ", tryText: "Do it ", lookFor: "See it", covers: ["F16-02", "F16-01"] }));
  assert.notEqual(a, checkHash({ title: "Add", tryText: "Do it now", lookFor: "See it", covers: ["F16-01", "F16-02"] }));
  assert.notEqual(a, checkHash({ title: "Add", tryText: "Do it", lookFor: "See it", covers: ["F16-01"] }));
});

test("the newest result for a check counts, whatever order the rows arrive in", () => {
  const m = latestByCheck([res("M06-01", "problem", "2026-12-01T10:00"), res("M06-01", "works", "2026-12-02T10:00"), res("M06-02", "problem", "2026-12-01T09:00")]);
  assert.equal(m.get("M06-01")?.status, "works");
  assert.equal(m.get("M06-02")?.status, "problem");
});

test("a result recorded against older wording asks for a retest and does not count as done", () => {
  assert.equal(checkState(check("M06-01"), undefined), "todo");
  assert.equal(checkState(check("M06-01"), { status: "works", content_hash: "h1" }), "works");
  assert.equal(checkState(check("M06-01"), { status: "problem", content_hash: "h1" }), "problem");
  assert.equal(checkState(check("M06-01", "h2"), { status: "works", content_hash: "h1" }), "retest");
});

test("progress counts done, problems and retests, and the mission status follows", () => {
  const checks = [check("M06-01"), check("M06-02"), check("M06-03", "h2"), check("M06-04")];
  const latest = latestByCheck([res("M06-01", "works", "1"), res("M06-02", "problem", "1"), res("M06-03", "works", "1")]);
  const p = progress(checks, latest);
  assert.deepEqual(p, { total: 4, done: 2, problems: 1, retest: 1 });
  assert.equal(missionStatus(p), "needs_attention");
  assert.equal(missionStatus({ total: 2, done: 2, problems: 0, retest: 0 }), "complete");
  assert.equal(missionStatus({ total: 2, done: 1, problems: 0, retest: 0 }), "in_progress");
  assert.equal(missionStatus({ total: 2, done: 1, problems: 0, retest: 1 }), "in_progress");
  assert.equal(missionStatus({ total: 2, done: 0, problems: 0, retest: 0 }), "not_started");
  assert.equal(missionStatus({ total: 2, done: 2 - 1, problems: 0, retest: 1 }) === "complete", false, "a retest keeps a mission from being complete");
});

test("missions are grouped by module in order, with the journeys last", () => {
  const rows = [
    { id: "J01", module_n: 0, journey: true, sort: 15 }, { id: "M06", module_n: 2, journey: false, sort: 6 }, { id: "M01", module_n: 1, journey: false, sort: 1 },
    { id: "M07", module_n: 2, journey: false, sort: 7 }, { id: "M14", module_n: 6, journey: false, sort: 14 },
  ];
  const g = groupMissions(rows);
  assert.deepEqual(g.map((x) => x.key), ["module-1", "module-2", "module-6", "journeys"]);
  assert.deepEqual(g[1]!.missions.map((m) => m.id), ["M06", "M07"]);
});

test("a detailed case links to its own module's Test guide", () => {
  assert.equal(caseHref(2, "F16-01"), "/modules/2?tab=guide&open=F16#F16-01");
  assert.equal(caseHref(undefined, "F99-01"), null);
  assert.equal(caseHref(0, "F99-01"), null);
});

test("a problem needs a note, works does not, and nothing else is accepted", () => {
  assert.deepEqual(cleanResult({ status: "works", notes: "" }), { ok: true, status: "works", notes: null });
  assert.deepEqual(cleanResult({ status: "works", notes: "  fine  " }), { ok: true, status: "works", notes: "fine" });
  assert.equal(cleanResult({ status: "problem", notes: "no" }).ok, false);
  assert.equal(cleanResult({ status: "problem", notes: "The tag still says Priority" }).ok, true);
  assert.equal(cleanResult({ status: "pass", notes: "x" }).ok, false);
});
