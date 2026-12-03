"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { TimeEntry } from "@/lib/types";
import { fmtClock, fmtDuration, parseClock } from "@/lib/utils";
import { Field, Modal } from "./ui";

export default function EntryModal({
  entry, date, memberId, onClose,
}: { entry?: TimeEntry; date: string; memberId: string; onClose: () => void }) {
  const { projects, tasks, tags, add, update, remove, projectById } = useStore();
  const [description, setDescription] = useState(entry?.description ?? "");
  const [taskId, setTaskId] = useState(entry?.taskId ?? "");
  const [projectId, setProjectId] = useState(entry?.projectId ?? "");
  const [start, setStart] = useState(fmtClock(entry?.start ?? 9 * 60));
  const [end, setEnd] = useState(fmtClock(entry?.end ?? 10 * 60));
  const [tagIds, setTagIds] = useState<string[]>(entry?.tagIds ?? []);
  const [billable, setBillable] = useState(entry?.billable ?? true);
  const [isBreak, setIsBreak] = useState(entry?.isBreak ?? false);
  const [error, setError] = useState("");

  const s = parseClock(start);
  const e = parseClock(end);
  const valid = s !== null && e !== null && e > s;

  function pickTask(id: string) {
    setTaskId(id);
    const t = tasks.find((x) => x.id === id);
    if (t) {
      setProjectId(t.projectId);
      if (!description) setDescription(t.title);
      setTagIds(t.tagIds);
      setBillable(projectById(t.projectId)?.billable ?? false);
    }
  }

  const [busy, setBusy] = useState(false);

  async function save() {
    if (!valid) return setError("End time must be after start time (HH:MM).");
    const data = {
      memberId, date, start: s!, end: e!,
      taskId: isBreak ? null : taskId || null,
      projectId: isBreak ? null : projectId || null,
      description: isBreak ? "Break" : description || "(no description)",
      tagIds: isBreak ? [] : tagIds,
      billable: isBreak ? false : billable,
      isBreak,
    };
    setBusy(true);
    const ok = entry ? await update("entries", entry.id, data) : Boolean(await add("entries", data));
    setBusy(false);
    if (ok) onClose();
  }

  async function del() {
    if (!entry || !confirm("Delete this time entry?")) return;
    if (await remove("entries", [entry.id])) onClose();
  }

  return (
    <Modal
      title={entry ? "Edit time entry" : "Add time entry"}
      onClose={onClose}
      footer={
        <>
          {entry && (
            <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={del}>
              Delete
            </button>
          )}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <div className="form-grid">
        <div className="full">
          <label className="checkbox"><input type="checkbox" checked={isBreak} onChange={(ev) => setIsBreak(ev.target.checked)} /> This is a break</label>
        </div>
        {!isBreak && (
          <>
            <Field label="Task" full>
              <select className="select" value={taskId} onChange={(ev) => pickTask(ev.target.value)}>
                <option value="">— No task —</option>
                {tasks.filter((t) => t.status !== "Done" || t.id === taskId).map((t) => (
                  <option key={t.id} value={t.id}>{t.key} · {t.title}</option>
                ))}
              </select>
            </Field>
            <Field label="Description" full>
              <input className="input" value={description} onChange={(ev) => setDescription(ev.target.value)} placeholder="What did you work on?" />
            </Field>
            <Field label="Project">
              <select className="select" value={projectId} onChange={(ev) => { setProjectId(ev.target.value); setBillable(projectById(ev.target.value)?.billable ?? false); }}>
                <option value="">— No project —</option>
                {projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Billable">
              <label className="checkbox" style={{ height: 36 }}>
                <input type="checkbox" checked={billable} onChange={(ev) => setBillable(ev.target.checked)} /> Billable time
              </label>
            </Field>
          </>
        )}
        <Field label="Start (HH:MM)">
          <input className="input" value={start} onChange={(ev) => setStart(ev.target.value)} />
        </Field>
        <Field label="End (HH:MM)">
          <input className="input" value={end} onChange={(ev) => setEnd(ev.target.value)} />
        </Field>
        <div className="full subtle">Duration: <b>{valid ? fmtDuration(e! - s!) : "—"}</b></div>
        {!isBreak && (
          <Field label="Tags & work type" full>
            <div className="toolbar">
              {tags.map((t) => {
                const on = tagIds.includes(t.id);
                return (
                  <button key={t.id} type="button" className={`chip ${on ? "" : "chip-outline"}`}
                    style={on ? { background: "#e8f1fc", color: "#1b64be" } : undefined}
                    onClick={() => setTagIds(on ? tagIds.filter((x) => x !== t.id) : [...tagIds, t.id])}>
                    {t.isWorkType ? "◆ " : "# "}{t.name}
                  </button>
                );
              })}
            </div>
          </Field>
        )}
        {error && <div className="full" style={{ color: "var(--danger)" }}>{error}</div>}
      </div>
    </Modal>
  );
}
