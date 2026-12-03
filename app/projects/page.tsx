"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Archive, ArchiveRestore, Pencil } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Project } from "@/lib/types";
import { SERIES, fmtDuration, fmtMoney } from "@/lib/utils";
import { AvatarStack, Field, Modal, Progress } from "@/components/ui";

function ProjectModal({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { clients, members, add, update, remove } = useStore();
  const [f, setF] = useState<Omit<Project, "id">>(project ?? {
    name: "", code: "", color: SERIES[0], clientId: clients[0]?.id ?? null, billable: true, rate: 50, budgetHours: 100, archived: false, memberIds: [],
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  function save() {
    if (!f.name.trim()) return;
    const data = { ...f, code: f.code || f.name.split(" ").map((w) => w[0]).join("").slice(0, 3).toUpperCase() };
    if (project) update("projects", project.id, data); else add("projects", data);
    onClose();
  }

  return (
    <Modal title={project ? "Edit project" : "New project"} onClose={onClose} footer={
      <>
        {project && <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={() => { remove("projects", [project.id]); onClose(); }}>Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!f.name.trim()}>Save</button>
      </>
    }>
      <div className="form-grid">
        <Field label="Project name" full><input className="input" autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Code"><input className="input" value={f.code} maxLength={4} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="Auto" /></Field>
        <Field label="Client">
          <select className="select" value={f.clientId ?? ""} onChange={(e) => set("clientId", e.target.value || null)}>
            <option value="">No client</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Color" full>
          <div className="toolbar">
            {SERIES.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => set("color", c)}
                style={{ width: 28, height: 28, borderRadius: "50%", background: c, border: f.color === c ? "3px solid #191919" : "3px solid #fff", boxShadow: "0 0 0 1px #e3e5e9" }} />
            ))}
          </div>
        </Field>
        <Field label="Hourly rate"><input type="number" className="input" value={f.rate} onChange={(e) => set("rate", Number(e.target.value))} /></Field>
        <Field label="Budget (hours)"><input type="number" className="input" value={f.budgetHours} onChange={(e) => set("budgetHours", Number(e.target.value))} /></Field>
        <div className="full"><label className="checkbox"><input type="checkbox" checked={f.billable} onChange={(e) => set("billable", e.target.checked)} /> Billable by default</label></div>
        <Field label="Members" full>
          <div className="toolbar">
            {members.map((m) => {
              const on = f.memberIds.includes(m.id);
              return (
                <button key={m.id} type="button" className={`chip ${on ? "" : "chip-outline"}`} style={on ? { background: "#e8f1fc", color: "#1b64be" } : undefined}
                  onClick={() => set("memberIds", on ? f.memberIds.filter((x) => x !== m.id) : [...f.memberIds, m.id])}>
                  {on ? "✓ " : ""}{m.name}
                </button>
              );
            })}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

export default function ProjectsPage() {
  const { projects, entries, tasks, clientById, memberById, update } = useStore();
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Project | "new" | null>(null);

  const spent = useMemo(() => {
    const m: Record<string, number> = {};
    entries.forEach((e) => { if (e.projectId && !e.isBreak) m[e.projectId] = (m[e.projectId] ?? 0) + e.end - e.start; });
    return m;
  }, [entries]);

  const list = projects.filter((p) => p.archived === showArchived && p.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <h1>Projects</h1>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> New project</button>
      </div>
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search"><Search size={16} /><input className="input" placeholder="Search projects" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="seg">
          <button className={!showArchived ? "on" : ""} onClick={() => setShowArchived(false)}>Active ({projects.filter((p) => !p.archived).length})</button>
          <button className={showArchived ? "on" : ""} onClick={() => setShowArchived(true)}>Archived ({projects.filter((p) => p.archived).length})</button>
        </div>
      </div>
      <div className="card">
        <table className="table">
          <thead><tr><th>Project</th><th>Client</th><th>Team</th><th className="num">Tasks</th><th style={{ width: 220 }}>Budget</th><th className="num">Rate</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => {
              const used = spent[p.id] ?? 0;
              return (
                <tr key={p.id}>
                  <td>
                    <span className="proj">
                      <span className="dot" style={{ background: p.color, display: "grid", placeItems: "center", color: "#fff", fontSize: 9, fontWeight: 700, width: 26, height: 26 }}>{p.code}</span>
                      <span><div style={{ fontWeight: 500 }}>{p.name}</div>{!p.billable && <div className="muted" style={{ fontSize: 12 }}>Non-billable</div>}</span>
                    </span>
                  </td>
                  <td>{clientById(p.clientId)?.name ?? <span className="muted">—</span>}</td>
                  <td><AvatarStack list={p.memberIds.map(memberById)} /></td>
                  <td className="num">{tasks.filter((t) => t.projectId === p.id).length}</td>
                  <td>
                    <Progress value={used} max={p.budgetHours * 60} />
                    <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{fmtDuration(used)} of {p.budgetHours} h</div>
                  </td>
                  <td className="num">{p.billable ? `${fmtMoney(p.rate)}/h` : "—"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(p)}><Pencil size={15} /></button>
                    <button className="icon-btn" title={p.archived ? "Restore" : "Archive"} onClick={() => update("projects", p.id, { archived: !p.archived })}>
                      {p.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && <div className="empty">No projects</div>}
      </div>
      {editing && <ProjectModal project={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
