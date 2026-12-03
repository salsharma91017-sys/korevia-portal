"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordCheck } from "@/app/modules/[n]/mission-actions";

export type CoveredCase = { id: string; title: string; status: "pass" | "fail" | null };

/** Works or Problem for one mission check. Works records passes for the cases not yet passed; Problem asks which case. */
export default function CheckForm({ checkId, cases }: { checkId: string; cases: CoveredCase[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const toRecord = cases.filter((c) => c.status !== "pass");

  async function save(status: "works" | "problem") {
    setBusy(true);
    setMessage(null);
    try {
      const res = await recordCheck({ checkId, status, notes, failedCases: failed });
      if ("error" in res && res.error) throw new Error(res.error);
      setMessage({ kind: "ok", text: status === "works" ? "Saved. The cases below now show a pass." : "Problem saved." });
      setNotes("");
      setAsking(false);
      setFailed([]);
      router.refresh();
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="check-form">
      <label htmlFor={`note-${checkId}`}>Note <span className="muted">(needed for a problem, optional for works)</span></label>
      <textarea id={`note-${checkId}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1800} rows={2} />
      {asking && (
        <fieldset className="pick">
          <legend>Which case had the problem?</legend>
          {cases.map((c) => (
            <label key={c.id}>
              <input type="checkbox" checked={failed.includes(c.id)} onChange={(e) => setFailed(e.target.checked ? [...failed, c.id] : failed.filter((x) => x !== c.id))} />
              <span className="mono">{c.id}</span> {c.title}
            </label>
          ))}
        </fieldset>
      )}
      <div className="row" style={{ marginTop: ".5rem" }}>
        {!asking && <button type="button" className="mk works" disabled={busy || toRecord.length === 0} onClick={() => save("works")}>Works</button>}
        {!asking && <button type="button" className="mk problem" disabled={busy} onClick={() => setAsking(true)}>Problem&hellip;</button>}
        {asking && <button type="button" className="mk problem" disabled={busy} onClick={() => save("problem")}>Report the problem</button>}
        {asking && <button type="button" className="secondary" disabled={busy} onClick={() => { setAsking(false); setFailed([]); }}>Cancel</button>}
        {!asking && <span className="muted small">Works saves a pass for {toRecord.length} case{toRecord.length === 1 ? "" : "s"}{toRecord.length < cases.length ? " (the others already pass)" : ""}.</span>}
        {message && <span className={message.kind === "ok" ? "notice" : "error"} role={message.kind === "ok" ? "status" : "alert"} style={{ margin: 0 }}>{message.text}</span>}
      </div>
    </div>
  );
}
