import { MISSION_STATUS_LABEL, type MissionStatus } from "@/lib/missions";

export function MissionPill({ status }: { status: MissionStatus }) {
  return <span className={`pill mstat-${status}`}>{MISSION_STATUS_LABEL[status]}</span>;
}

/** A thin bar: green for done, red for the part with problems. */
export function ProgressBar({ done, problems, total }: { done: number; problems: number; total: number }) {
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  return (
    <div className="mbar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} checks done`}>
      <span className="ok" style={{ width: `${pct(done - problems)}%` }} />
      <span className="bad" style={{ width: `${pct(problems)}%` }} />
    </div>
  );
}
