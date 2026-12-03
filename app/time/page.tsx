"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Play, Square, CalendarDays, ChevronLeft, ChevronRight, ChevronDown, MoreHorizontal, Trash2,
  Lock, DollarSign, ListFilter, Plus, Copy,
} from "lucide-react";
import { useStore } from "@/lib/store";
import type { TimeEntry } from "@/lib/types";
import { addDays, fmtClock, fmtDateLong, fmtDuration, fmtTimer, todayISO } from "@/lib/utils";
import Timeline from "@/components/Timeline";
import EntryModal from "@/components/EntryModal";
import { Avatar, Dropdown, useToast } from "@/components/ui";

type View = { kind: "me" } | { kind: "member"; id: string } | { kind: "team"; id: string };
type Sort = "time-desc" | "time-asc" | "duration";

export default function TimePage() {
  const store = useStore();
  const { entries, tasks, projects, tags, members, teams, timer, currentUserId, taskById, projectById, memberById, tagById } = store;
  const [date, setDate] = useState(todayISO());
  const [view, setView] = useState<View>({ kind: "me" });
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<TimeEntry | "new" | null>(null);
  const [sort, setSort] = useState<Sort>("time-desc");
  const [desc, setDesc] = useState("");
  const [taskId, setTaskId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [now, setNow] = useState(Date.now());
  const toast = useToast();

  useEffect(() => {
    if (!timer) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timer]);

  const memberIds = useMemo(() => {
    if (view.kind === "me") return [currentUserId];
    if (view.kind === "member") return [view.id];
    return teams.find((t) => t.id === view.id)?.memberIds ?? [];
  }, [view, currentUserId, teams]);

  // Managers can view the teams they manage; admins can view everyone.
  const viewableTeams = store.isAdmin ? teams : teams.filter((t) => t.managerId === currentUserId);
  const viewableMemberIds = new Set(viewableTeams.flatMap((t) => t.memberIds));

  const isMine = view.kind === "me" || (view.kind === "member" && view.id === currentUserId);
  const showMember = memberIds.length > 1;

  const dayEntries = useMemo(() => {
    const list = entries.filter((e) => e.date === date && memberIds.includes(e.memberId));
    return list.sort((a, b) =>
      sort === "time-asc" ? a.start - b.start : sort === "duration" ? (b.end - b.start) - (a.end - a.start) : b.start - a.start,
    );
  }, [entries, date, memberIds, sort]);

  const total = dayEntries.filter((e) => !e.isBreak).reduce((s, e) => s + e.end - e.start, 0);
  const brk = dayEntries.filter((e) => e.isBreak).reduce((s, e) => s + e.end - e.start, 0);
  const billable = dayEntries.filter((e) => e.billable && !e.isBreak).reduce((s, e) => s + e.end - e.start, 0);
  const timerSec = timer ? Math.max(0, (now - timer.startedAt) / 1000) : 0;

  const selectable = dayEntries.filter((e) => !e.locked && isMine);
  const selEntries = dayEntries.filter((e) => selected.includes(e.id));
  const selMinutes = selEntries.reduce((s, e) => s + e.end - e.start, 0);
  const allSelected = selectable.length > 0 && selectable.every((e) => selected.includes(e.id));

  const viewLabel =
    view.kind === "me" ? "My Time" :
    view.kind === "member" ? memberById(view.id)?.name ?? "" :
    `${teams.find((t) => t.id === view.id)?.name} team`;

  function goTo(d: string) {
    setDate(d);
    setSelected([]);
    store.ensureEntriesFrom(d);
  }

  async function toggleTimer() {
    if (timer) {
      if (await store.stopTimer()) toast.show("Timer stopped");
      setDate(todayISO());
      setView({ kind: "me" });
      return;
    }
    const t = taskById(taskId || null);
    const ok = await store.startTimer({
      description: desc || t?.title || "",
      taskId: taskId || null,
      projectId: projectId || t?.projectId || null,
      tagIds: t?.tagIds ?? [],
    });
    if (ok) { setDesc(""); setTaskId(""); setProjectId(""); }
  }

  async function continueEntry(e: TimeEntry) {
    // starting a timer on the server stops any running one first
    if (await store.startTimer({ description: e.description, taskId: e.taskId, projectId: e.projectId, tagIds: e.tagIds })) {
      toast.show(`Timer started: ${e.description}`);
    }
  }

  async function bulk(action: "update" | "addTag" | "setWorkType", extra: { patch?: Partial<TimeEntry>; tag?: string }, msg: string) {
    if (await store.bulkEntries(selected, action, extra)) toast.show(msg);
  }

  return (
    <>
      <div className="page-head">
        <button className={`play ${timer ? "running" : ""}`} onClick={toggleTimer} aria-label={timer ? "Stop timer" : "Start timer"}>
          {timer ? <Square size={18} fill="#fff" /> : <Play size={22} fill="#fff" style={{ marginLeft: 3 }} />}
        </button>
        <button className="stop" onClick={() => timer && toggleTimer()} disabled={!timer} aria-label="Stop">
          <Square size={16} fill="currentColor" />
        </button>
        <h1>{viewLabel}</h1>
        {store.isManager && <div style={{ width: 1, height: 32, background: "var(--border)" }} />}
        {store.isManager && <Dropdown
          trigger={() => (
            <button className="btn btn-ghost" style={{ fontSize: 20, color: "var(--text-3)", fontWeight: 400, height: 40 }}>
              Select User or Team <ChevronDown size={18} />
            </button>
          )}
        >
          {(close) => (
            <>
              <button className={`dropdown-item ${view.kind === "me" ? "on" : ""}`} onClick={() => { setView({ kind: "me" }); setSelected([]); close(); }}>My Time</button>
              <div className="muted" style={{ fontSize: 11, padding: "8px 10px 2px", textTransform: "uppercase" }}>Teams</div>
              {viewableTeams.map((t) => (
                <button key={t.id} className="dropdown-item" onClick={() => { setView({ kind: "team", id: t.id }); setSelected([]); close(); }}>
                  {t.name} <span className="muted">({t.memberIds.length})</span>
                </button>
              ))}
              <div className="muted" style={{ fontSize: 11, padding: "8px 10px 2px", textTransform: "uppercase" }}>Members</div>
              {members.filter((m) => m.id !== currentUserId && m.status !== "invited" && (store.isAdmin || viewableMemberIds.has(m.id))).map((m) => (
                <button key={m.id} className="dropdown-item" onClick={() => { setView({ kind: "member", id: m.id }); setSelected([]); close(); }}>
                  <Avatar member={m} /> {m.name}
                </button>
              ))}
            </>
          )}
        </Dropdown>}
        <div className="spacer" />
        <div className="date-nav">
          <span className="label"><CalendarDays size={20} />{date === todayISO() ? "Today" : fmtDateLong(date)}</span>
          <button className="icon-btn" onClick={() => goTo(addDays(date, -1))} aria-label="Previous day"><ChevronLeft size={20} /></button>
          <button className="icon-btn" onClick={() => goTo(todayISO())} aria-label="Today" title="Today">●</button>
          <button className="icon-btn" onClick={() => goTo(addDays(date, 1))} aria-label="Next day" disabled={date >= todayISO()}><ChevronRight size={20} /></button>
        </div>
      </div>

      {/* Timer input */}
      {!timer ? (
        <div className="timer-box" style={{ marginBottom: 16 }}>
          <input className="input" style={{ flex: 2 }} placeholder="What are you working on?" value={desc}
            onChange={(e) => setDesc(e.target.value)} onKeyDown={(e) => e.key === "Enter" && toggleTimer()} />
          <select className="select" style={{ flex: 1 }} value={taskId} onChange={(e) => {
            setTaskId(e.target.value);
            const t = taskById(e.target.value);
            if (t) setProjectId(t.projectId);
          }}>
            <option value="">Task (optional)</option>
            {tasks.filter((t) => t.status !== "Done").map((t) => <option key={t.id} value={t.id}>{t.key} · {t.title}</option>)}
          </select>
          <select className="select" style={{ flex: 1 }} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Project (optional)</option>
            {projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={toggleTimer}><Play size={14} /> Start</button>
        </div>
      ) : (
        <div className="timer-box" style={{ marginBottom: 16, borderColor: "#f5c2c2" }}>
          <span className="pulse" style={{ background: "var(--danger)" }} />
          <b style={{ flex: 1 }}>{timer.description || "(no description)"}</b>
          {timer.projectId && <span className="proj"><span className="dot-sm" style={{ background: projectById(timer.projectId)?.color }} />{projectById(timer.projectId)?.name}</span>}
          <span className="timer-clock">{fmtTimer(timerSec)}</span>
          <button className="btn btn-danger" onClick={toggleTimer}><Square size={14} /> Stop</button>
        </div>
      )}

      {/* Summary + timeline */}
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          <div className="stats" style={{ flex: 1 }}>
            <div className="stat"><div className="stat-label">Total</div><div className="stat-value">{fmtDuration(total)}</div></div>
            <div className="stat"><div className="stat-label">Break</div><div className="stat-value" style={{ fontWeight: 400 }}>{fmtDuration(brk)}</div></div>
            <div className="stat"><div className="stat-label">Billable</div><div className="stat-value">{fmtDuration(billable)}</div></div>
          </div>
          <Dropdown align="right" trigger={() => <button className="icon-btn" aria-label="More"><MoreHorizontal size={20} /></button>}>
            {(close) => (
              <>
                <button className="dropdown-item" disabled={!isMine} onClick={() => { setEditing("new"); close(); }}><Plus size={14} /> Add time manually</button>
                <button className="dropdown-item" onClick={() => {
                  const csv = ["Date,Start,End,Task,Description,Project,Billable",
                    ...dayEntries.map((e) => [e.date, fmtClock(e.start), fmtClock(e.end), taskById(e.taskId)?.key ?? "", `"${e.description}"`, projectById(e.projectId)?.name ?? "", e.billable].join(","))].join("\n");
                  navigator.clipboard?.writeText(csv);
                  toast.show("Day copied to clipboard as CSV");
                  close();
                }}><Copy size={14} /> Copy day as CSV</button>
              </>
            )}
          </Dropdown>
        </div>
        <Timeline entries={dayEntries.filter((e) => !showMember || e.memberId === memberIds[0])} onSelect={(e) => isMine && !e.locked && setEditing(e)} />
        {showMember && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Timeline shows {memberById(memberIds[0])?.name}; the list below shows the whole team.</div>}
      </div>

      {/* Entries */}
      <div className="card">
        <div className="card-head" style={{ justifyContent: "flex-start" }}>
          {isMine && (
            <label className="checkbox">
              <input type="checkbox" checked={allSelected}
                ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !allSelected; }}
                onChange={() => setSelected(allSelected ? [] : selectable.map((e) => e.id))} />
              <span className="subtle">
                {selected.length ? `${selected.length} time ${selected.length === 1 ? "entry" : "entries"} selected (${fmtDuration(selMinutes)})` : "Select entries"}
              </span>
            </label>
          )}
          {!isMine && <span className="subtle">{dayEntries.length} entries · read-only</span>}

          {selected.length > 0 && (
            <div className="toolbar" style={{ marginLeft: 12 }}>
              <Dropdown trigger={() => <button className="btn">Project</button>}>
                {(close) => projects.filter((p) => !p.archived).map((p) => (
                  <button key={p.id} className="dropdown-item" onClick={() => { bulk("update", { patch: { projectId: p.id, billable: p.billable } }, `Moved to ${p.name}`); close(); }}>
                    <span className="dot-sm" style={{ background: p.color }} /> {p.name}
                  </button>
                ))}
              </Dropdown>
              <Dropdown trigger={() => <button className="btn">Tags</button>}>
                {(close) => tags.filter((t) => !t.isWorkType).map((t) => (
                  <button key={t.id} className="dropdown-item" onClick={() => { bulk("addTag", { tag: t.id }, `Tag "${t.name}" added`); close(); }}># {t.name}</button>
                ))}
              </Dropdown>
              <Dropdown trigger={() => <button className="btn">Work type</button>}>
                {(close) => tags.filter((t) => t.isWorkType).map((t) => (
                  <button key={t.id} className="dropdown-item" onClick={() => { bulk("setWorkType", { tag: t.id }, `Work type set to ${t.name}`); close(); }}>◆ {t.name}</button>
                ))}
              </Dropdown>
              <Dropdown trigger={() => <button className="btn">More</button>}>
                {(close) => (
                  <>
                    <button className="dropdown-item" onClick={() => { bulk("update", { patch: { billable: true } }, "Marked billable"); close(); }}>Mark as billable</button>
                    <button className="dropdown-item" onClick={() => { bulk("update", { patch: { billable: false } }, "Marked non-billable"); close(); }}>Mark as non-billable</button>
                    <button className="dropdown-item" onClick={() => { bulk("update", { patch: { locked: true } }, "Entries locked"); setSelected([]); close(); }}>Lock entries</button>
                    <button className="dropdown-item" onClick={async () => {
                      close();
                      let ok = 0;
                      for (const e of selEntries) {
                        const { id, ...rest } = e; void id;
                        if (await store.add("entries", { ...rest, date: addDays(e.date, 1) })) ok++;
                      }
                      if (ok) toast.show(`Duplicated ${ok} ${ok === 1 ? "entry" : "entries"} to the next day`);
                    }}>Duplicate to next day</button>
                  </>
                )}
              </Dropdown>
              <button className="btn" onClick={async () => {
                const n = selected.length;
                if (!confirm(`Delete ${n} time ${n === 1 ? "entry" : "entries"}?`)) return;
                if (await store.remove("entries", selected)) toast.show(`${n} deleted`);
                setSelected([]);
              }}>
                <Trash2 size={16} /> Delete
              </button>
            </div>
          )}
          <div style={{ flex: 1 }} />
          {isMine && <button className="btn btn-outline btn-sm" onClick={() => setEditing("new")}><Plus size={14} /> Add time</button>}
          <Dropdown align="right" trigger={() => <button className="icon-btn" aria-label="Sort"><ListFilter size={18} /></button>}>
            {(close) => (
              ([["time-desc", "Latest first"], ["time-asc", "Earliest first"], ["duration", "Longest first"]] as [Sort, string][]).map(([k, l]) => (
                <button key={k} className={`dropdown-item ${sort === k ? "on" : ""}`} onClick={() => { setSort(k); close(); }}>{l}</button>
              ))
            )}
          </Dropdown>
        </div>

        {timer && date === todayISO() && isMine && (
          <div className="list-row" style={{ background: "#fff8f8" }}>
            <span style={{ width: 16 }} />
            <span className="grow"><b>{timer.description || "(no description)"}</b> <span className="muted">— running</span></span>
            <span className="num">{fmtClock(new Date(timer.startedAt).getHours() * 60 + new Date(timer.startedAt).getMinutes())} – now</span>
            <span className="num timer-clock" style={{ fontSize: 14 }}>{fmtTimer(timerSec)}</span>
            <span style={{ width: 32 }} />
          </div>
        )}

        {dayEntries.length === 0 && !timer && <div className="empty">No time entries. Start the timer or add time manually.</div>}

        {dayEntries.map((e) => {
          const t = taskById(e.taskId);
          const p = projectById(e.projectId);
          const wt = e.tagIds.map(tagById).find((x) => x?.isWorkType);
          const otherTags = e.tagIds.map(tagById).filter((x) => x && !x.isWorkType);
          const checked = selected.includes(e.id);
          const canEdit = isMine && !e.locked;
          return (
            <div key={e.id} className={`list-row ${checked ? "selected" : ""}`}>
              {isMine ? (
                <input type="checkbox" style={{ width: 16, height: 16, accentColor: "var(--primary)" }}
                  checked={checked} disabled={e.locked}
                  onChange={() => setSelected(checked ? selected.filter((x) => x !== e.id) : [...selected, e.id])} />
              ) : null}
              {showMember && <Avatar member={memberById(e.memberId)} />}
              <span className="grow" style={{ cursor: canEdit ? "pointer" : "default" }} onClick={() => canEdit && setEditing(e)}>
                {e.isBreak ? <span>Break</span> : (
                  <>
                    {t && <span className="task-key" style={{ marginRight: 10 }}>{t.key}</span>}
                    {e.description}
                    {otherTags.map((x) => <span key={x!.id} className="chip chip-outline" style={{ marginLeft: 8 }}># {x!.name}</span>)}
                  </>
                )}
              </span>
              {wt && <span className="chip">{wt.name}</span>}
              {!e.isBreak && <span style={{ width: 170, flexShrink: 0, minWidth: 0 }}>{p ? <span className="proj" style={{ maxWidth: "100%" }} title={p.name}><span className="dot" style={{ background: p.color }} /><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span></span> : <span className="muted">No project</span>}</span>}
              <span style={{ width: 20, display: "grid", placeItems: "center" }} title={e.locked ? "Locked" : e.billable ? "Billable" : "Non-billable"}>
                {e.locked ? <Lock size={15} /> : e.billable ? <DollarSign size={16} /> : null}
              </span>
              <span className="num" style={{ width: 110, textAlign: "right" }}>{fmtClock(e.start)} - {fmtClock(e.end)}</span>
              <span className="num" style={{ width: 90, textAlign: "right" }}>{fmtDuration(e.end - e.start)}</span>
              <button className="icon-btn" onClick={() => continueEntry(e)} disabled={!isMine || e.isBreak} title="Continue this task">
                <Play size={14} fill="#c2c7cf" color="#c2c7cf" />
              </button>
            </div>
          );
        })}
      </div>

      {editing && (
        <EntryModal
          entry={editing === "new" ? undefined : editing}
          date={date}
          memberId={currentUserId}
          onClose={() => setEditing(null)}
        />
      )}
      {toast.node}
    </>
  );
}
