import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requireSession } from "@/lib/auth";
import { missionDetail } from "@/lib/mission-data";
import { AUTO_LABEL, caseHref, checkState, missionStatus, progress, latestByCheck } from "@/lib/missions";
import { fmtDateTime } from "@/lib/format";
import { MissionPill, ProgressBar } from "@/components/MissionPill";
import CheckForm from "@/components/CheckForm";
import { signedUrls } from "@/lib/storage";

const STATE_LABEL = { todo: "Not done yet", works: "Works", problem: "Problem", retest: "Wording changed, please retest" } as const;

export default async function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const id = (await params).id;
  if (!/^[MJ]\d\d$/.test(id)) notFound();
  const d = await missionDetail(id);
  if (!d) notFound();
  const { mission: m, checks, results, cases } = d;
  const latest = latestByCheck(results);
  const p = progress(checks, latest);
  const canRecord = can.recordCheck(session.role);
  const pack = d.packPath ? (await signedUrls([d.packPath]))[d.packPath] : undefined;

  return (
    <main className="portal">
      <p className="hint"><Link href="/missions">&larr; All missions</Link></p>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ margin: 0 }}><span className="mono muted">{m.id}</span> {m.title}</h1>
        <MissionPill status={missionStatus(p)} />
      </div>
      <p className="lead" style={{ margin: ".5rem 0" }}>{m.goal}</p>
      <div className="card">
        <dl className="mfacts">
          <div><dt>Sign in as</dt><dd>{m.sign_in_as || "Any login"}</dd></div>
          <div><dt>Time</dt><dd>{m.time_text ? `About ${m.time_text}` : "Not stated"}</dd></div>
          <div><dt>Progress</dt><dd>{p.done} of {p.total} checks{p.problems ? `, ${p.problems} with a problem` : ""}</dd></div>
        </dl>
        <ProgressBar done={p.done} problems={p.problems} total={p.total} />
        {!canRecord && <p className="hint" style={{ marginBottom: 0 }}>Your login can look at the missions but not record results.</p>}
        {pack && <p className="hint" style={{ marginBottom: 0 }}><a href={pack}>Download the printable checklist (Word)</a></p>}
      </div>

      <ol className="mchecks">
        {checks.map((c) => {
          const last = latest.get(c.id);
          const state = checkState(c, last);
          const history = results.filter((r) => r.check_id === c.id);
          return (
            <li key={c.id} id={c.id} className={`mcheck st-${state}`}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <h2><span className="mono muted">{c.id}</span> {c.title}</h2>
                <span className={`pill mchk-${state}`}>{STATE_LABEL[state]}</span>
              </div>
              <p><b>Try:</b> {c.try_text}</p>
              <p><b>Look for:</b> {c.look_for}</p>
              {c.auto && <p className="hint">{AUTO_LABEL[c.auto]}. Your check is still worth doing, because it looks at the screen like a person.</p>}

              {c.covers.length > 0 && (
                <details>
                  <summary>See the detailed steps ({c.covers.length})</summary>
                  <ul>
                    {c.covers.map((cid) => {
                      const k = cases.get(cid);
                      const href = caseHref(k?.module_n, cid);
                      return <li key={cid}>{href ? <Link href={href}>{cid}</Link> : <span className="mono">{cid}</span>} {k?.title ?? ""}</li>;
                    })}
                  </ul>
                </details>
              )}

              {last && (
                <p className="muted small">
                  Last result: {last.status === "works" ? "Works" : "Problem"} by {last.tester_name}, {fmtDateTime(last.created_at)}{last.notes ? `. “${last.notes}”` : ""}
                </p>
              )}
              {canRecord && <CheckForm checkId={c.id} current={state === "works" || state === "problem" ? state : null} />}

              {history.length > 1 && (
                <details>
                  <summary>Earlier results ({history.length - 1})</summary>
                  <ul>
                    {history.slice(1).map((r) => (
                      <li key={r.id}>{r.status === "works" ? "Works" : "Problem"} · {r.tester_name} · {fmtDateTime(r.created_at)}{r.notes ? ` · ${r.notes}` : ""}{r.content_hash !== c.content_hash ? " · older wording" : ""}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
