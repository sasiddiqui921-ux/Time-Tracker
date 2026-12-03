"use client";

import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Team } from "@/lib/types";
import { fmtDuration, startOfWeek, todayISO } from "@/lib/utils";
import { Avatar, Field, Modal } from "@/components/ui";

function TeamModal({ team, onClose }: { team?: Team; onClose: () => void }) {
  const { members, add, update, remove, currentUserId } = useStore();
  const [f, setF] = useState<Omit<Team, "id">>(team ?? { name: "", managerId: currentUserId, memberIds: [currentUserId] });
  async function save() {
    if (!f.name.trim()) return;
    const data = { ...f, memberIds: Array.from(new Set([...f.memberIds, f.managerId])) };
    const ok = team ? await update("teams", team.id, data) : Boolean(await add("teams", data));
    if (!ok) return;
    onClose();
  }
  return (
    <Modal title={team ? "Edit team" : "New team"} onClose={onClose} footer={
      <>
        {team && <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={async () => { if (confirm(`Delete ${team.name}?`) && await remove("teams", [team.id])) onClose(); }}>Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!f.name.trim()}>Save</button>
      </>
    }>
      <div className="form-grid">
        <Field label="Team name"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Manager">
          <select className="select" value={f.managerId} onChange={(e) => setF({ ...f, managerId: e.target.value })}>
            {members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Field label="Members" full>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {members.map((m) => (
              <label key={m.id} className="checkbox">
                <input type="checkbox" checked={f.memberIds.includes(m.id)}
                  onChange={(e) => setF({ ...f, memberIds: e.target.checked ? [...f.memberIds, m.id] : f.memberIds.filter((x) => x !== m.id) })} />
                <Avatar member={m} /> {m.name}
              </label>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

export default function TeamsPage() {
  const { teams, entries, memberById } = useStore();
  const [editing, setEditing] = useState<Team | "new" | null>(null);
  const weekStart = startOfWeek(todayISO());

  return (
    <>
      <div className="page-head">
        <h1>Teams</h1>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> New team</button>
      </div>
      <div className="grid grid-3">
        {teams.map((t) => {
          const week = entries.filter((e) => t.memberIds.includes(e.memberId) && e.date >= weekStart && !e.isBreak).reduce((s, e) => s + e.end - e.start, 0);
          const mgr = memberById(t.managerId);
          return (
            <div key={t.id} className="card">
              <div className="card-head">
                <div>
                  <h2>{t.name}</h2>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{t.memberIds.length} members · {fmtDuration(week)} this week</div>
                </div>
                <button className="icon-btn" title="Edit" onClick={() => setEditing(t)}><Pencil size={15} /></button>
              </div>
              {t.memberIds.map((id) => {
                const m = memberById(id);
                if (!m) return null;
                return (
                  <div key={id} className="list-row" style={{ minHeight: 48 }}>
                    <Avatar member={m} />
                    <span className="grow">{m.name}<div className="muted" style={{ fontSize: 12 }}>{m.title}</div></span>
                    {mgr?.id === id && <span className="chip">Manager</span>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!teams.length && <div className="card empty">No teams yet</div>}
      {editing && <TeamModal team={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
