import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { listMissions } from "@/lib/mission-data";
import { groupMissions, progress, missionStatus } from "@/lib/missions";
import { MissionPill, ProgressBar } from "@/components/MissionPill";
import { signedUrls } from "@/lib/storage";

export const metadata = { title: "Test missions" };

export default async function MissionsPage() {
  await requireSession();
  const d = await listMissions();
  const groups = groupMissions(d.missions);
  const byMission = new Map<string, typeof d.checks>();
  for (const c of d.checks) byMission.set(c.mission_id, [...(byMission.get(c.mission_id) ?? []), c]);
  const pack = d.packPath ? (await signedUrls([d.packPath]))[d.packPath] : undefined;

  const all = d.checks.length ? progress(d.checks, d.latest) : { total: 0, done: 0, problems: 0, retest: 0 };

  return (
    <main className="portal">
      <p className="eyebrow dark">Testing</p>
      <h1>Test missions</h1>
      <p className="lead">Each mission is a goal in one part of the system. Work through its checks in one sitting, say Works or Problem, and add a note if something is off. The detailed step-by-step guides are still there if you need them.</p>

      {d.missions.length === 0 ? (
        <div className="card"><p style={{ margin: 0 }}>No missions have arrived yet. They appear here after the next automatic test run.</p></div>
      ) : (
        <>
          <div className="stats">
            <div className="stat"><b>{all.done} of {all.total}</b><span>checks done</span></div>
            <div className="stat"><b>{all.problems}</b><span>problems reported</span></div>
            <div className="stat"><b>{all.retest}</b><span>to test again</span></div>
          </div>
          {pack && <p className="hint"><a href={pack}>Download the printable checklist (Word)</a></p>}

          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`h-${g.key}`}>
              <h2 id={`h-${g.key}`} className="mgroup">{g.module_n === 0 ? "Whole journeys" : `${g.module_n}. ${d.moduleNames.get(g.module_n) ?? "Module"}`}</h2>
              <div className="mgrid">
                {g.missions.map((m) => {
                  const checks = byMission.get(m.id) ?? [];
                  const p = progress(checks, d.latest);
                  return (
                    <Link key={m.id} href={`/missions/${m.id}`} className="mcard">
                      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                        <span className="mono muted">{m.id}</span>
                        <MissionPill status={missionStatus(p)} />
                      </div>
                      <h3>{m.title}</h3>
                      <p className="muted">{m.goal}</p>
                      <ProgressBar done={p.done} problems={p.problems} total={p.total} />
                      <p className="muted small">{p.done} of {p.total} checks{p.retest ? ` · ${p.retest} to test again` : ""}{m.time_text ? ` · about ${m.time_text}` : ""}</p>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
