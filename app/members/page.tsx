"use client";

import { useState } from "react";
import { UserPlus, Search, Pencil } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Member, Role } from "@/lib/types";
import { SERIES, fmtMoney } from "@/lib/utils";
import { Avatar, Field, Modal } from "@/components/ui";

const ROLES: Role[] = ["Owner", "Admin", "Manager", "User"];

function MemberModal({ member, onClose }: { member?: Member; onClose: () => void }) {
  const { add, update, remove, members, currentUserId } = useStore();
  const [f, setF] = useState<Omit<Member, "id">>(member ?? {
    name: "", email: "", role: "User", title: "", rate: 40, active: true, color: SERIES[members.length % 8],
  });
  const [busy, setBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const valid = f.name.trim() && /\S+@\S+\.\S+/.test(f.email);
  const isSelf = member?.id === currentUserId;
  const isOwner = member?.role === "Owner";

  async function save() {
    if (!valid) return;
    setBusy(true);
    if (member) {
      // send only what changed; role/status of the owner or yourself can't be changed
      const patch: Partial<Member> = { name: f.name, title: f.title, rate: f.rate };
      if (f.role !== member.role) patch.role = f.role;
      if (f.active !== member.active) patch.active = f.active;
      const ok = await update("members", member.id, patch);
      setBusy(false);
      if (ok) onClose();
    } else {
      const res = await add("members", f);
      setBusy(false);
      if (res?.inviteUrl) setInviteUrl(res.inviteUrl);
    }
  }

  if (inviteUrl) {
    return (
      <Modal title="Invitation created" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
        <p style={{ marginTop: 0 }}>Send this link to <b>{f.name}</b> ({f.email}). They'll set a password and join the workspace. The link expires in 7 days.</p>
        <div className="invite-link">
          <input className="input" readOnly value={inviteUrl} onFocus={(e) => e.target.select()} />
          <button className="btn btn-outline" onClick={() => navigator.clipboard?.writeText(inviteUrl)}>Copy</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={member ? "Edit member" : "Invite member"} onClose={onClose} footer={
      <>
        {member && !isSelf && !isOwner && (
          <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={async () => {
            if (confirm(`Remove ${member.name}? Members who have tracked time can only be deactivated.`) && await remove("members", [member.id])) onClose();
          }}>Remove</button>
        )}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!valid || busy}>{busy ? "Saving…" : member ? "Save" : "Create invite"}</button>
      </>
    }>
      <div className="form-grid">
        <Field label="Full name"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" disabled={Boolean(member)} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Job title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Role">
          <select className="select" value={f.role} disabled={isOwner || isSelf} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ROLES.filter((r) => r !== "Owner" || member?.role === "Owner").map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Hourly cost rate"><input type="number" className="input" value={f.rate} onChange={(e) => setF({ ...f, rate: Number(e.target.value) })} /></Field>
        <Field label="Status">
          <label className="checkbox" style={{ height: 36 }}><input type="checkbox" disabled={isOwner || isSelf} checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        </Field>
      </div>
    </Modal>
  );
}

export default function MembersPage() {
  const { members, teams, update, currentUserId, resendInvite, notify } = useStore();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const list = members.filter((m) => (!role || m.role === role) && `${m.name} ${m.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <h1>Members</h1>
        <span className="subtle">{members.filter((m) => m.active && m.status !== "invited").length} active · {members.filter((m) => m.status === "invited").length} invited · {members.length} total</span>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing("new")}><UserPlus size={16} /> Invite member</button>
      </div>
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search"><Search size={16} /><input className="input" placeholder="Search members" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="select" style={{ width: 150 }} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      <div className="card">
        <div className="table-scroll"><table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Teams</th><th className="num">Rate</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} style={{ opacity: m.active ? 1 : 0.6 }}>
                <td><span className="proj"><Avatar member={m} /><span><div style={{ fontWeight: 500 }}>{m.name}</div><div className="muted" style={{ fontSize: 12 }}>{m.title}</div></span></span></td>
                <td className="subtle">{m.email}</td>
                <td>
                  {m.role === "Owner" || m.id === currentUserId ? <span className="chip">{m.role}</span> : (
                    <select className="select" style={{ height: 30, width: 120 }} value={m.role} onChange={(e) => update("members", m.id, { role: e.target.value as Role })}>
                      {ROLES.filter((r) => r !== "Owner").map((r) => <option key={r}>{r}</option>)}
                    </select>
                  )}
                </td>
                <td>
                  <div className="toolbar" style={{ gap: 4 }}>
                    {teams.filter((t) => t.memberIds.includes(m.id)).map((t) => <span key={t.id} className="chip">{t.name}</span>)}
                  </div>
                </td>
                <td className="num">{fmtMoney(m.rate)}/h</td>
                <td>
                  {m.status === "invited" ? (
                    <span className="toolbar" style={{ gap: 6 }}>
                      <span className="status status-progress">✉ Invited</span>
                      <button className="btn btn-ghost btn-sm" onClick={async () => {
                        const url = await resendInvite(m.id);
                        if (url) { navigator.clipboard?.writeText(url); notify(`New invite link copied: ${url}`); }
                      }}>New link</button>
                    </span>
                  ) : m.active ? <span className="status status-done">● Active</span> : <span className="status status-idle">○ Deactivated</span>}
                </td>
                <td><button className="icon-btn" title="Edit" onClick={() => setEditing(m)}><Pencil size={15} /></button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {!list.length && <div className="empty">No members found</div>}
      </div>
      {editing && <MemberModal member={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
