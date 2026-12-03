"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Pencil, Building2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Client } from "@/lib/types";
import { fmtDuration, fmtMoney } from "@/lib/utils";
import { Field, Modal } from "@/components/ui";

function ClientModal({ client, onClose }: { client?: Client; onClose: () => void }) {
  const { add, update, remove, projects } = useStore();
  const [f, setF] = useState<Omit<Client, "id">>(client ?? { name: "", email: "", currency: "USD", rate: 50 });
  const inUse = client ? projects.some((p) => p.clientId === client.id) : false;

  function save() {
    if (!f.name.trim()) return;
    if (client) update("clients", client.id, f); else add("clients", f);
    onClose();
  }
  return (
    <Modal title={client ? "Edit client" : "New client"} onClose={onClose} footer={
      <>
        {client && (
          <button className="btn btn-danger" style={{ marginRight: "auto" }} disabled={inUse} title={inUse ? "Client has projects" : ""}
            onClick={() => { remove("clients", [client.id]); onClose(); }}>Delete</button>
        )}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!f.name.trim()}>Save</button>
      </>
    }>
      <div className="form-grid">
        <Field label="Client name" full><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Billing email" full><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Currency">
          <select className="select" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            {["USD", "EUR", "GBP", "INR", "CAD", "AUD"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Default hourly rate"><input type="number" className="input" value={f.rate} onChange={(e) => setF({ ...f, rate: Number(e.target.value) })} /></Field>
      </div>
    </Modal>
  );
}

export default function ClientsPage() {
  const { clients, projects, entries } = useStore();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Client | "new" | null>(null);

  const stats = useMemo(() => {
    const r: Record<string, { min: number; amount: number }> = {};
    entries.forEach((e) => {
      if (e.isBreak) return;
      const p = projects.find((x) => x.id === e.projectId);
      if (!p?.clientId) return;
      const s = (r[p.clientId] ??= { min: 0, amount: 0 });
      s.min += e.end - e.start;
      if (e.billable) s.amount += ((e.end - e.start) / 60) * p.rate;
    });
    return r;
  }, [entries, projects]);

  const list = clients.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <h1>Clients</h1>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> New client</button>
      </div>
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search"><Search size={16} /><input className="input" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="card">
        <table className="table">
          <thead><tr><th>Client</th><th>Projects</th><th>Currency</th><th className="num">Rate</th><th className="num">Tracked (last 4 weeks)</th><th className="num">Billable amount</th><th></th></tr></thead>
          <tbody>
            {list.map((c) => {
              const ps = projects.filter((p) => p.clientId === c.id);
              return (
                <tr key={c.id}>
                  <td>
                    <span className="proj">
                      <span className="avatar" style={{ background: "#eef0f3", color: "#5f6670", borderRadius: 8 }}><Building2 size={16} /></span>
                      <span><div style={{ fontWeight: 500 }}>{c.name}</div><div className="muted" style={{ fontSize: 12 }}>{c.email}</div></span>
                    </span>
                  </td>
                  <td>
                    <div className="toolbar" style={{ gap: 4 }}>
                      {ps.map((p) => <span key={p.id} className="chip"><span className="dot-sm" style={{ background: p.color }} />{p.name}</span>)}
                      {!ps.length && <span className="muted">—</span>}
                    </div>
                  </td>
                  <td>{c.currency}</td>
                  <td className="num">{c.rate ? fmtMoney(c.rate, c.currency) + "/h" : "—"}</td>
                  <td className="num">{fmtDuration(stats[c.id]?.min ?? 0)}</td>
                  <td className="num">{fmtMoney(stats[c.id]?.amount ?? 0, c.currency)}</td>
                  <td><button className="icon-btn" title="Edit" onClick={() => setEditing(c)}><Pencil size={15} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && <div className="empty">No clients</div>}
      </div>
      {editing && <ClientModal client={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
