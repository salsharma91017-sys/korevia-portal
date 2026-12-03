"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { recordCheck } from "@/app/missions/[id]/actions";

/** Works or Problem for one check, with a note (needed for Problem). */
export default function CheckForm({ checkId, current }: { checkId: string; current: "works" | "problem" | null }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function save(status: "works" | "problem") {
    setBusy(true);
    setMessage(null);
    try {
      const res = await recordCheck({ checkId, status, notes });
      if ("error" in res && res.error) throw new Error(res.error);
      setMessage({ kind: "ok", text: "Saved." });
      setNotes("");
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
      <textarea id={`note-${checkId}`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
      <div className="row" style={{ marginTop: ".5rem" }}>
        <button type="button" className={`mk works${current === "works" ? " on" : ""}`} disabled={busy} onClick={() => save("works")}>Works</button>
        <button type="button" className={`mk problem${current === "problem" ? " on" : ""}`} disabled={busy} onClick={() => save("problem")}>Problem</button>
        {message && <span className={message.kind === "ok" ? "notice" : "error"} role={message.kind === "ok" ? "status" : "alert"} style={{ margin: 0 }}>{message.text}</span>}
      </div>
    </div>
  );
}
