import { can, requireSession } from "@/lib/auth";
import { loadMissions } from "@/lib/mission-data";
import { signedUrls } from "@/lib/storage";
import MissionList from "@/components/MissionList";

export const metadata = { title: "Journeys" };

export default async function JourneysPage() {
  const session = await requireSession();
  const data = await loadMissions({ journeys: true });
  const pack = data.packPath ? (await signedUrls([data.packPath]))[data.packPath] : undefined;
  return (
    <main className="portal">
      <p className="eyebrow dark">Testing</p>
      <h1>Whole journeys</h1>
      <p className="lead">A few end-to-end checks that follow one piece of work across several modules. Pressing Works or Problem records the result against the detailed test cases it covers, the same results you see in each module&apos;s Test tab.</p>
      {pack && <p className="hint"><a href={pack}>Download the printable checklist (Word)</a></p>}
      {data.missions.length === 0 ? <div className="card"><p style={{ margin: 0 }}>No journeys have arrived yet. They appear here after the next automatic test run.</p></div> : <MissionList data={data} canRecord={can.recordResult(session.role)} />}
    </main>
  );
}
