"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Tag as TagIcon, Briefcase } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDuration } from "@/lib/utils";
import { useToast } from "@/components/ui";

export default function TagsPage() {
  const { tags, entries, tasks, add, update, remove } = useStore();
  const [name, setName] = useState("");
  const [isWorkType, setIsWorkType] = useState(false);
  const toast = useToast();

  const usage = useMemo(() => {
    const r: Record<string, { min: number; tasks: number }> = {};
    tags.forEach((t) => (r[t.id] = { min: 0, tasks: 0 }));
    entries.forEach((e) => e.tagIds.forEach((id) => { if (r[id]) r[id].min += e.end - e.start; }));
    tasks.forEach((t) => t.tagIds.forEach((id) => { if (r[id]) r[id].tasks++; }));
    return r;
  }, [tags, entries, tasks]);

  function create() {
    const n = name.trim();
    if (!n) return;
    if (tags.some((t) => t.name.toLowerCase() === n.toLowerCase())) return toast.show("A tag with this name already exists");
    add("tags", { name: n, isWorkType });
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
        <table className="table">
          <thead><tr><th>Name</th><th className="num">Tasks</th><th className="num">Tracked</th><th></th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td>
                  <input className="input" style={{ border: "1px solid transparent", height: 30, padding: "0 6px" }} value={t.name}
                    onChange={(e) => update("tags", t.id, { name: e.target.value })} aria-label="Tag name" />
                </td>
                <td className="num">{usage[t.id]?.tasks ?? 0}</td>
                <td className="num">{fmtDuration(usage[t.id]?.min ?? 0)}</td>
                <td style={{ width: 40 }}>
                  <button className="icon-btn" title="Delete" onClick={() => { remove("tags", [t.id]); toast.show(`"${t.name}" deleted`); }}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4} className="empty">None yet</td></tr>}
          </tbody>
        </table>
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
