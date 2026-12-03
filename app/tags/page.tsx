"use client";

import { useState } from "react";
import { Plus, Trash2, Tag as TagIcon, Briefcase } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDuration } from "@/lib/utils";
import { useToast } from "@/components/ui";

export default function TagsPage() {
  const { tags, add, update, remove } = useStore();
  const [name, setName] = useState("");
  const [isWorkType, setIsWorkType] = useState(false);
  const toast = useToast();

  async function create() {
    const n = name.trim();
    if (!n) return;
    if (tags.some((t) => t.name.toLowerCase() === n.toLowerCase())) return toast.show("A tag with this name already exists");
    if (!(await add("tags", { name: n, isWorkType }))) return;
    setName("");
    toast.show(`${isWorkType ? "Work type" : "Tag"} "${n}" created`);
  }

  const section = (wt: boolean) => {
    const list = tags.filter((t) => t.isWorkType === wt);
    return (
      <div className="card">
        <div className="card-head">
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>{wt ? <Briefcase size={16} /> : <TagIcon size={16} />}{wt ? "Work types" : "Tags"}</h2>
          <span className="muted" style={{ fontSize: 12 }}>{wt ? "One per entry, used for billing & reports" : "Any number per entry"}</span>
        </div>
        <div className="table-scroll"><table className="table">
          <thead><tr><th>Name</th><th className="num">Tasks</th><th className="num">Tracked</th><th></th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td>
                  {/* saved when the field loses focus or Enter is pressed */}
                  <input key={`${t.id}-${t.name}`} className="input" style={{ border: "1px solid transparent", height: 30, padding: "0 6px" }} defaultValue={t.name}
                    onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.name) update("tags", t.id, { name: v }); else e.target.value = t.name; }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} aria-label="Tag name" />
                </td>
                <td className="num">{t.taskCount ?? 0}</td>
                <td className="num">{fmtDuration(t.trackedMin ?? 0)}</td>
                <td style={{ width: 40 }}>
                  <button className="icon-btn" title="Delete" onClick={async () => {
                    if (confirm(`Delete "${t.name}"? It will be removed from all tasks and time entries.`) && await remove("tags", [t.id])) toast.show(`"${t.name}" deleted`);
                  }}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4} className="empty">None yet</td></tr>}
          </tbody>
        </table></div>
      </div>
    );
  };

  return (
    <>
      <div className="page-head"><h1>Tags</h1></div>
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="toolbar">
          <input className="input" style={{ maxWidth: 320 }} placeholder="New tag name" value={name}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
          <label className="checkbox"><input type="checkbox" checked={isWorkType} onChange={(e) => setIsWorkType(e.target.checked)} /> Work type</label>
          <button className="btn btn-primary" onClick={create} disabled={!name.trim()}><Plus size={16} /> Add</button>
        </div>
      </div>
      <div className="grid grid-2">
        {section(true)}
        {section(false)}
      </div>
      {toast.node}
    </>
  );
}
