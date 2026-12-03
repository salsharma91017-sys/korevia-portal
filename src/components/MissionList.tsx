import Link from "next/link";
import CheckForm from "@/components/CheckForm";
import { MISSION_STATUS_LABEL, AUTO_LABEL, caseHref, checkProgress, missionStatus, missionProgress } from "@/lib/missions";
import type { MissionData } from "@/lib/mission-data";

function ProgressBar({ done, problems, total }: { done: number; problems: number; total: number }) {
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  return (
    <div className="mbar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} checks done`}>
      <span className="ok" style={{ width: `${pct(done)}%` }} />
      <span className="bad" style={{ width: `${pct(problems)}%` }} />
    </div>
  );
}

const STATE_LABEL = { done: "Done", problem: "Problem reported", partial: "Part done", todo: "Not done yet" } as const;

/** Goals and their checks. Progress comes from the normal test results for the cases each check covers. */
export default function MissionList({ data, canRecord }: { data: MissionData; canRecord: boolean }) {
  return (
    <>
      {data.missions.map((m) => {
        const checks = data.checks.filter((c) => c.mission_id === m.id);
        const progress = checks.map((c) => checkProgress(c.covers, data.known, data.latest));
        const mp = missionProgress(progress);
        const status = missionStatus(progress);
        return (
          <section key={m.id} className="card mission" aria-labelledby={`h-${m.id}`}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <h3 id={`h-${m.id}`}><span className="mono muted">{m.id}</span> {m.title}</h3>
              <span className={`pill mstat-${status}`}>{MISSION_STATUS_LABEL[status]}</span>
            </div>
            <p className="muted" style={{ margin: ".25rem 0" }}>{m.goal}{m.time_text ? ` About ${m.time_text}.` : ""}</p>
            {m.sign_in_as && <p className="muted small" style={{ margin: ".25rem 0" }}>Sign in as: {m.sign_in_as}</p>}
            <ProgressBar done={mp.done} problems={mp.problems} total={mp.total} />
            <p className="muted small" style={{ margin: 0 }}>{mp.done} of {mp.total} checks done{mp.problems ? `, ${mp.problems} with a problem` : ""}</p>

            <details className="mission-checks" open={status !== "complete"}>
              <summary>{status === "complete" ? "Show the checks" : "Checks"}</summary>
              <ol className="mchecks">
                {checks.map((c, i) => {
                  const p = progress[i];
                  const covered = c.covers.map((id) => ({ id, title: data.cases.get(id)?.title ?? "", status: data.latest.get(id)?.status ?? null, known: data.known.has(id), module_n: data.cases.get(id)?.module_n }));
                  return (
                    <li key={c.id} id={c.id} className={`mcheck st-${p.state}`}>
                      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                        <h4><span className="mono muted">{c.id}</span> {c.title}</h4>
                        <span className={`pill mchk-${p.state}`}>{STATE_LABEL[p.state]}{p.state === "partial" ? `: ${p.passed} of ${p.total} cases` : ""}</span>
                      </div>
                      <p><b>Try:</b> {c.try_text}</p>
                      <p><b>Look for:</b> {c.look_for}</p>
                      {c.auto && <p className="hint">{AUTO_LABEL[c.auto]}. A person still needs to check it.</p>}
                      <p className="small">
                        Covers:{" "}
                        {covered.map((k) => {
                          const href = caseHref(k.module_n, k.id);
                          const tag = !k.known ? "not published yet" : k.status === "pass" ? "tested, pass" : k.status === "fail" ? "tested, fail" : "not tested";
                          return (
                            <span key={k.id} className={`chip ${k.status ?? ""}`} title={k.title}>
                              {href ? <Link href={href}>{k.id}</Link> : <span className="mono">{k.id}</span>} {tag}
                            </span>
                          );
                        })}
                      </p>
                      {p.state === "done" && <p className="muted small">All the cases this check covers have a pass recorded. Nothing to do unless you want to test again.</p>}
                      {canRecord && p.total > 0 && (
                        <CheckForm checkId={c.id} cases={covered.filter((k) => k.known).map((k) => ({ id: k.id, title: k.title, status: k.status }))} />
                      )}
                    </li>
                  );
                })}
              </ol>
            </details>
          </section>
        );
      })}
    </>
  );
}
