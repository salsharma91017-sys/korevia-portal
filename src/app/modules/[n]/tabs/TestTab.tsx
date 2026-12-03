import { can, type Session } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { ResultPill } from "@/components/Pill";
import ManualResultForm from "@/components/ManualResultForm";
import MissionList from "@/components/MissionList";
import { GuideBlocks } from "@/components/GuideView";
import { latestPerCase } from "@/lib/missions";
import { parseGuide, splitByCase } from "@/lib/guide";
import type { MissionData } from "@/lib/mission-data";
import type { ModuleRow } from "@/lib/types";
import type { moduleDetail } from "@/lib/data";

type Detail = Awaited<ReturnType<typeof moduleDetail>>;

/** Instructions and results together: the module's goals on top, then every test case with its steps, automatic result, people's results and the form to record one. */
export default function TestTab({ m, d, urls, session, missions, packUrl, openCase }: {
  m: ModuleRow; d: Detail; urls: Record<string, string>; session: Session; missions: MissionData; packUrl?: string; openCase?: string;
}) {
  if (d.cases.length === 0 && d.guides.length === 0) {
    return <p className="panel muted">No test guides have been published for this module yet. They appear here automatically as features are built.</p>;
  }
  const canRecord = can.recordResult(session.role);
  const auto = new Map(d.results.map((r) => [r.case_id, r]));
  const manualBy = new Map<string, Detail["manual"]>();
  for (const r of d.manual) manualBy.set(r.case_id, [...(manualBy.get(r.case_id) ?? []), r]);
  const latest = latestPerCase(d.manual);
  const shotUrl: Record<string, string> = {};
  for (const s of d.shots) if (urls[s.path]) shotUrl[s.name] = urls[s.path];
  const casesBy = new Map<string, Detail["cases"]>();
  for (const c of d.cases) casesBy.set(c.feature_code, [...(casesBy.get(c.feature_code) ?? []), c]);

  const run = d.latest;
  const autoPass = d.results.filter((r) => r.status === "pass").length;
  const tested = d.cases.filter((c) => latest.has(c.case_id)).length;
  const problems = d.cases.filter((c) => latest.get(c.case_id)?.status === "fail").length;

  return (
    <>
      <div className="stats">
        <div className="stat"><b>{tested} of {d.cases.length}</b><span>cases tested by a person</span></div>
        <div className="stat"><b>{run ? `${autoPass} of ${d.results.length}` : "-"}</b><span>passed automatically</span></div>
        <div className="stat"><b>{problems}</b><span>with a problem</span></div>
      </div>
      {run ? (
        <p className="muted">
          Automatic run: {fmtDateTime(run.created_at)}, build <span className="mono">{run.commit_sha.slice(0, 7)}</span>
          {run.run_url && <> &middot; <a href={run.run_url} target="_blank" rel="noreferrer">view the run</a></>}
          {packUrl && <> &middot; <a href={packUrl}>Word test pack</a></>}
        </p>
      ) : (
        <p className="panel muted">No automatic run yet.</p>
      )}

      {missions.missions.length > 0 && (
        <>
          <h2 className="tsec">Start with a goal</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Each goal groups a few checks you can do in one sitting. Pressing Works records a pass for the detailed cases a check covers, so you do not have to do them one by one. Cases someone has already tested keep their result.
            {missions.packPath ? " The printable checklist is on the Whole journeys page." : ""}
          </p>
          <MissionList data={missions} canRecord={canRecord} />
        </>
      )}

      <h2 className="tsec">All test cases</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        The steps and the results together, for every case. Do the steps in the UAT site, then record your result on the case. The pictures are from the latest automatic run, so you can see what each screen should look like.
      </p>
      {d.guides.map((g) => {
        const { intro, cases } = splitByCase(parseGuide(g.body_md));
        const list = casesBy.get(g.feature_code) ?? [];
        const open = d.guides.length === 1 || list.some((c) => c.case_id === openCase);
        const done = list.filter((c) => latest.has(c.case_id)).length;
        return (
          <details key={g.feature_code} className="panel" open={open}>
            <summary><span className="mono">{g.feature_code}</span> {g.title} <span className="muted">&middot; {done} of {list.length} tested by a person</span></summary>
            {g.roles && <p className="hint">Who: {g.roles}</p>}
            {intro.length > 0 && <GuideBlocks blocks={intro} shots={shotUrl} />}
            {list.map((c) => {
              const a = auto.get(c.case_id);
              const mine = manualBy.get(c.case_id) ?? [];
              const newest = latest.get(c.case_id);
              return (
                <details key={c.case_id} id={c.case_id} className="panel case-card" open={c.case_id === openCase}>
                  <summary>
                    <span className="mono">{c.case_id}</span> {c.title}{" "}
                    {a ? <span className="pill-wrap">Automatic: <ResultPill status={a.status} /></span> : <span className="pill none">Not automated</span>}{" "}
                    <span className="pill-wrap">Person: {newest ? <ResultPill status={newest.status} /> : <span className="pill none">Not tested</span>}</span>
                  </summary>
                  <GuideBlocks blocks={cases.get(c.case_id) ?? []} shots={shotUrl} />
                  {a?.status === "fail" && a.error && <p className="warn mono" style={{ whiteSpace: "pre-wrap" }}>{a.error}</p>}
                  {mine.length > 0 && (
                    <table className="compact">
                      <thead><tr><th>Tested by</th><th>When</th><th>Result</th><th>Notes</th></tr></thead>
                      <tbody>
                        {mine.map((r) => (
                          <tr key={r.id}>
                            <td>{r.tester_name}</td>
                            <td>{fmtDateTime(r.created_at)}</td>
                            <td><ResultPill status={r.status} /></td>
                            <td>
                              {r.notes}
                              {r.screenshot_paths.length > 0 && (
                                <div className="thumbs">
                                  {r.screenshot_paths.map((p) => urls[p] && (
                                    <a key={p} href={urls[p]} target="_blank" rel="noreferrer">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={urls[p]} alt="Tester screenshot" loading="lazy" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {canRecord ? (
                    <details>
                      <summary>Record my result</summary>
                      <ManualResultForm n={m.n} caseId={c.case_id} />
                    </details>
                  ) : (
                    <p className="hint">Your login can view results but not record them.</p>
                  )}
                </details>
              );
            })}
          </details>
        );
      })}
    </>
  );
}
