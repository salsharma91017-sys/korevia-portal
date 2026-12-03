import test from "node:test";
import assert from "node:assert/strict";
import { checkHash, latestPerCase, checkProgress, missionStatus, missionProgress, sortMissions, caseHref, worksTargets, planCheckAction, missionNote } from "../src/lib/missions.ts";
import { parseGuide, splitByCase } from "../src/lib/guide.ts";

const row = (case_id: string, status: "pass" | "fail", created_at: string) => ({ case_id, status, created_at });
const known = new Set(["F01-01", "F01-02", "F01-03"]);

test("the fingerprint changes when the wording or the covered cases change, not when only the order or spacing does", () => {
  const a = checkHash({ title: "Add", tryText: "Do it", lookFor: "See it", covers: ["F16-01", "F16-02"] });
  assert.equal(a, checkHash({ title: " Add ", tryText: "Do it ", lookFor: "See it", covers: ["F16-02", "F16-01"] }));
  assert.notEqual(a, checkHash({ title: "Add", tryText: "Do it now", lookFor: "See it", covers: ["F16-01", "F16-02"] }));
});

test("the newest person result for each case counts, whatever order the rows arrive in", () => {
  const m = latestPerCase([row("F01-01", "fail", "2026-12-01T10:00"), row("F01-01", "pass", "2026-12-02T10:00"), row("F01-02", "fail", "2026-12-01T09:00")]);
  assert.equal(m.get("F01-01")?.status, "pass");
  assert.equal(m.get("F01-02")?.status, "fail");
});

test("a check is done only when every covered case passes; any fail is a problem; some passes is part done", () => {
  const covers = ["F01-01", "F01-02", "F01-03"];
  assert.equal(checkProgress(covers, known, latestPerCase([])).state, "todo");
  assert.equal(checkProgress(covers, known, latestPerCase([row("F01-01", "pass", "1")])).state, "partial");
  assert.equal(checkProgress(covers, known, latestPerCase([row("F01-01", "pass", "1"), row("F01-02", "pass", "1"), row("F01-03", "pass", "1")])).state, "done");
  const p = checkProgress(covers, known, latestPerCase([row("F01-01", "pass", "1"), row("F01-02", "fail", "1")]));
  assert.equal(p.state, "problem");
  assert.deepEqual(p.untested, ["F01-03"]);
});

test("a later pass fixes an earlier fail, so earlier Module 1 results carry over", () => {
  const latest = latestPerCase([row("F01-01", "fail", "1"), row("F01-01", "pass", "2")]);
  assert.equal(checkProgress(["F01-01"], known, latest).state, "done");
});

test("a covered case the portal does not know yet is set aside, not counted", () => {
  const p = checkProgress(["F01-01", "F99-01"], known, latestPerCase([row("F01-01", "pass", "1")]));
  assert.equal(p.state, "done");
  assert.deepEqual(p.unknown, ["F99-01"]);
  assert.equal(checkProgress(["F99-01"], known, latestPerCase([])).state, "todo");
});

test("the mission status follows its checks", () => {
  const st = (s: "done" | "problem" | "partial" | "todo") => ({ state: s, total: 1, passed: 0, failed: 0, untested: [], unknown: [] });
  assert.equal(missionStatus([st("todo"), st("todo")]), "not_started");
  assert.equal(missionStatus([st("done"), st("todo")]), "in_progress");
  assert.equal(missionStatus([st("partial")]), "in_progress");
  assert.equal(missionStatus([st("done"), st("done")]), "complete");
  assert.equal(missionStatus([st("done"), st("problem")]), "needs_attention");
  assert.equal(missionStatus([]), "not_started");
  assert.deepEqual(missionProgress([st("done"), st("problem"), st("todo")]), { total: 3, done: 1, problems: 1 });
});

test("Works records a pass only for known cases that do not already pass", () => {
  const latest = latestPerCase([row("F01-01", "pass", "1"), row("F01-02", "fail", "1")]);
  assert.deepEqual(worksTargets(["F01-01", "F01-02", "F01-03", "F99-01"], known, latest), ["F01-02", "F01-03"]);
  assert.deepEqual(worksTargets(["F01-01"], known, latest), []);
});

test("pressing Works or Problem is checked before anything is saved", () => {
  const covers = ["F01-01", "F01-02"];
  const latest = latestPerCase([row("F01-01", "pass", "1")]);
  assert.deepEqual(planCheckAction({ status: "works", notes: "  ok  ", failedCases: [] }, covers, known, latest), { ok: true, status: "pass", cases: ["F01-02"], notes: "ok" });
  assert.equal(planCheckAction({ status: "works", notes: "", failedCases: [] }, ["F01-01"], known, latest).ok, false);
  assert.equal(planCheckAction({ status: "problem", notes: "no", failedCases: ["F01-02"] }, covers, known, latest).ok, false);
  assert.equal(planCheckAction({ status: "problem", notes: "The tag still says Priority", failedCases: [] }, covers, known, latest).ok, false);
  assert.equal(planCheckAction({ status: "problem", notes: "The tag still says Priority", failedCases: ["F01-03"] }, covers, known, latest).ok, false);
  assert.deepEqual(planCheckAction({ status: "problem", notes: "The tag still says Priority", failedCases: ["F01-02", "F01-02"] }, covers, known, latest), { ok: true, status: "fail", cases: ["F01-02"], notes: "The tag still says Priority" });
  assert.equal(planCheckAction({ status: "bogus", notes: "", failedCases: [] }, covers, known, latest).ok, false);
});

test("the saved note says which mission check it came from", () => {
  assert.equal(missionNote("M01-03", null), "From mission check M01-03.");
  assert.equal(missionNote("M01-03", "Slow"), "From mission check M01-03. Slow");
});

test("journeys come after module missions", () => {
  const out = sortMissions([{ id: "J01", module_n: 0, journey: true, sort: 1 }, { id: "M02", module_n: 1, journey: false, sort: 2 }, { id: "M01", module_n: 1, journey: false, sort: 1 }]);
  assert.deepEqual(out.map((m) => m.id), ["M01", "M02", "J01"]);
});

test("a case link opens that case on its own module's Test tab", () => {
  assert.equal(caseHref(2, "F16-01"), "/modules/2?tab=test&case=F16-01#F16-01");
  assert.equal(caseHref(undefined, "F99-01"), null);
});

test("a guide splits into its opening paragraphs and one block list per case", () => {
  const md = "# F01 Title\n\nIntro line.\n\n## F01-01 First\n\n1. Do this.\n\n**Expected result.** It works.\n\n## F01-02 Second\n\n1. Do that.\n";
  const { intro, cases } = splitByCase(parseGuide(md));
  assert.equal(intro.length, 1);
  assert.deepEqual([...cases.keys()], ["F01-01", "F01-02"]);
  assert.equal(cases.get("F01-01")?.length, 2);
  assert.equal(cases.get("F01-02")?.length, 1);
});
