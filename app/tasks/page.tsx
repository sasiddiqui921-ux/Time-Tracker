"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Play } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Task, TaskStatus } from "@/lib/types";
import { fmtDateShort, fmtDuration, todayISO } from "@/lib/utils";
import TaskModal from "@/components/TaskModal";
import { Avatar, Progress, StatusBadge, useToast } from "@/components/ui";

const STATUSES: TaskStatus[] = ["Open", "In Progress", "Done"];

export default function TasksPage() {
  const { tasks, projects, members, entries, projectById, memberById, tagById, update, startTimer, stopTimer, timer } = useStore();
  const [mode, setMode] = useState<"list" | "board">("list");
  const [q, setQ] = useState("");
  const [project, setProject] = useState("");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const toast = useToast();

  const spent = useMemo(() => {
    const m: Record<string, number> = {};
    entries.forEach((e) => { if (e.taskId) m[e.taskId] = (m[e.taskId] ?? 0) + e.end - e.start; });
    return m;
  }, [entries]);

  const filtered = tasks.filter((t) =>
    (!q || `${t.key} ${t.title}`.toLowerCase().includes(q.toLowerCase())) &&
    (!project || t.projectId === project) &&
    (!assignee || t.assigneeId === assignee) &&
    (!status || t.status === status),
  );

  function start(t: Task) {
    if (timer) stopTimer();
    startTimer({ description: t.title, taskId: t.id, projectId: t.projectId, tagIds: t.tagIds });
    toast.show(`Timer started: ${t.title}`);
  }

  return (
    <>
      <div className="page-head">
        <h1>Tasks</h1>
        <div className="spacer" />
        <div className="seg">
          <button className={mode === "list" ? "on" : ""} onClick={() => setMode("list")}>List</button>
          <button className={mode === "board" ? "on" : ""} onClick={() => setMode("board")}>Board</button>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> New task</button>
      </div>

      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search"><Search size={16} /><input className="input" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="select" style={{ width: 170 }} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="select" style={{ width: 170 }} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">All assignees</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        {mode === "list" && (
          <select className="select" style={{ width: 150 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
        <span className="muted">{filtered.length} tasks</span>
      </div>

      {mode === "list" ? (
        <div className="card">
          <table className="table">
            <thead>
              <tr><th>Task</th><th>Project</th><th>Assignee</th><th>Status</th><th>Due</th><th style={{ width: 170 }}>Estimate</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const p = projectById(t.projectId);
                const overdue = t.status !== "Done" && t.dueDate < todayISO();
                return (
                  <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => setEditing(t)}>
                    <td>
                      <span className="task-key" style={{ marginRight: 8 }}>{t.key}</span>
                      <span style={{ textDecoration: t.status === "Done" ? "line-through" : undefined, color: t.status === "Done" ? "var(--text-3)" : undefined }}>{t.title}</span>
                      {t.tagIds.map((id) => <span key={id} className="chip chip-outline" style={{ marginLeft: 6 }}>{tagById(id)?.name}</span>)}
                    </td>
                    <td><span className="proj"><span className="dot-sm" style={{ background: p?.color }} />{p?.name}</span></td>
                    <td><span className="proj"><Avatar member={memberById(t.assigneeId)} />{memberById(t.assigneeId)?.name}</span></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select className="select" style={{ height: 30, width: 130 }} value={t.status} onChange={(e) => update("tasks", t.id, { status: e.target.value as TaskStatus })}>
                        {STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="num" style={{ color: overdue ? "var(--danger)" : undefined }}>{fmtDateShort(t.dueDate)}{overdue && " ⚠"}</td>
                    <td>
                      <Progress value={spent[t.id] ?? 0} max={t.estimateMin} />
                      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{fmtDuration(spent[t.id] ?? 0)} / {fmtDuration(t.estimateMin)}</div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button className="icon-btn" title="Start timer" disabled={t.status === "Done"} onClick={() => start(t)}><Play size={14} fill="currentColor" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && <div className="empty">No tasks match your filters</div>}
        </div>
      ) : (
        <div className="kanban">
          {STATUSES.map((s) => {
            const col = filtered.filter((t) => t.status === s);
            return (
              <div key={s} className={`kanban-col ${over === s ? "drop" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(s); }}
                onDragLeave={() => setOver(null)}
                onDrop={() => { if (dragId) update("tasks", dragId, { status: s }); setDragId(null); setOver(null); }}>
                <h3><span>{s}</span><span>{col.length}</span></h3>
                {col.map((t) => {
                  const p = projectById(t.projectId);
                  return (
                    <div key={t.id} className="kanban-card" draggable onDragStart={() => setDragId(t.id)} onClick={() => setEditing(t)}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <span className="task-key" style={{ fontSize: 12 }}>{t.key}</span>
                        <StatusBadge status={t.status} />
                      </div>
                      <div style={{ fontWeight: 500, marginBottom: 10 }}>{t.title}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                        <span className="dot-sm" style={{ background: p?.color }} />
                        <span className="subtle" style={{ flex: 1 }}>{p?.name}</span>
                        <span className="muted num">{fmtDuration(spent[t.id] ?? 0)}</span>
                        <Avatar member={memberById(t.assigneeId)} />
                      </div>
                    </div>
                  );
                })}
                {!col.length && <div className="muted" style={{ textAlign: "center", padding: 20, fontSize: 13 }}>Drop tasks here</div>}
              </div>
            );
          })}
        </div>
      )}

      {editing && <TaskModal task={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {toast.node}
    </>
  );
}
