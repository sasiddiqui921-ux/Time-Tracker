"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { useStore } from "@/lib/store";
import type { TimeEntry } from "@/lib/types";
import { SERIES, addDays, fmtClock, fmtDateShort, fmtDuration, fmtMoney, startOfWeek, todayISO } from "@/lib/utils";
import { HBars, StackedBars } from "@/components/charts";
import { Avatar, Tile } from "@/components/ui";

type Range = "this-week" | "last-week" | "last-30" | "this-month";
type Group = "project" | "client" | "member" | "task" | "tag";

function rangeOf(r: Range): [string, string] {
  const t = todayISO();
  if (r === "this-week") { const s = startOfWeek(t); return [s, addDays(s, 6)]; }
  if (r === "last-week") { const s = addDays(startOfWeek(t), -7); return [s, addDays(s, 6)]; }
  if (r === "this-month") return [t.slice(0, 8) + "01", t];
  return [addDays(t, -29), t];
}

export default function ReportsPage() {
  const { entries, projects, members, clients, tags, projectById, clientById, memberById, taskById, tagById, workspace, ensureEntriesFrom } = useStore();
  const [range, setRange] = useState<Range>("this-week");
  const [group, setGroup] = useState<Group>("project");
  const [memberF, setMemberF] = useState("");
  const [projectF, setProjectF] = useState("");
  const [billableOnly, setBillableOnly] = useState(false);
  const [tab, setTab] = useState<"summary" | "detailed">("summary");
  const [from, to] = rangeOf(range);
  useEffect(() => ensureEntriesFrom(from), [from, ensureEntriesFrom]);

  const rows = useMemo(() => entries.filter((e) =>
    !e.isBreak && e.date >= from && e.date <= to &&
    (!memberF || e.memberId === memberF) && (!projectF || e.projectId === projectF) && (!billableOnly || e.billable),
  ), [entries, from, to, memberF, projectF, billableOnly]);

  const rateOf = (e: TimeEntry) => (e.billable ? projectById(e.projectId)?.rate ?? 0 : 0);
  const total = rows.reduce((s, e) => s + e.end - e.start, 0);
  const billable = rows.filter((e) => e.billable).reduce((s, e) => s + e.end - e.start, 0);
  const amount = rows.reduce((s, e) => s + ((e.end - e.start) / 60) * rateOf(e), 0);

  // grouping
  const keyOf = (e: TimeEntry): string[] => {
    switch (group) {
      case "project": return [e.projectId ?? "none"];
      case "client": return [projectById(e.projectId)?.clientId ?? "none"];
      case "member": return [e.memberId];
      case "task": return [e.taskId ?? "none"];
      case "tag": return e.tagIds.length ? e.tagIds : ["none"];
    }
  };
  const nameOf = (k: string) => {
    if (k === "none") return group === "project" ? "No project" : group === "client" ? "No client" : group === "task" ? "No task" : "Untagged";
    switch (group) {
      case "project": return projectById(k)?.name ?? k;
      case "client": return clientById(k)?.name ?? k;
      case "member": return memberById(k)?.name ?? k;
      case "task": return taskById(k)?.title ?? k;
      case "tag": return tagById(k)?.name ?? k;
    }
  };

  const groups = useMemo(() => {
    const m = new Map<string, { min: number; bill: number; amount: number; count: number }>();
    rows.forEach((e) => keyOf(e).forEach((k) => {
      const g = m.get(k) ?? { min: 0, bill: 0, amount: 0, count: 0 };
      const d = e.end - e.start;
      g.min += d; g.count++;
      if (e.billable) g.bill += d;
      g.amount += (d / 60) * rateOf(e);
      m.set(k, g);
    }));
    return [...m.entries()].sort((a, b) => b[1].min - a[1].min);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, group]);

  // Stable color per entity (projects/members own a color; others take fixed slots by id order)
  const colorOf = (k: string, idx: number) => {
    if (k === "none" || k === "other") return "#9aa1aa";
    if (group === "project") return projectById(k)?.color ?? SERIES[idx % 8];
    if (group === "member") return memberById(k)?.color ?? SERIES[idx % 8];
    const universe = group === "client" ? clients.map((c) => c.id) : group === "tag" ? tags.map((t) => t.id) : groups.map(([g]) => g);
    const i = universe.indexOf(k);
    return i >= 0 && i < 7 ? SERIES[i] : "#9aa1aa";
  };

  const top = groups.slice(0, 7).map(([k]) => k);
  const series = [...top.map((k, i) => ({ key: k, name: nameOf(k), color: colorOf(k, i) })),
    ...(groups.length > 7 ? [{ key: "other", name: "Other", color: "#9aa1aa" }] : [])];
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const chartData = days.map((d) => {
    const rec: Record<string, number> = {};
    rows.filter((e) => e.date === d).forEach((e) => keyOf(e).forEach((k) => {
      const kk = top.includes(k) ? k : "other";
      rec[kk] = (rec[kk] ?? 0) + e.end - e.start;
    }));
    return rec;
  });

  function exportCSV() {
    const lines = ["Date,Member,Project,Client,Task,Description,Start,End,Duration (h),Billable,Amount"];
    rows.forEach((e) => {
      const p = projectById(e.projectId);
      lines.push([e.date, memberById(e.memberId)?.name, p?.name ?? "", clientById(p?.clientId ?? null)?.name ?? "",
        taskById(e.taskId)?.key ?? "", `"${e.description.replace(/"/g, '""')}"`, fmtClock(e.start), fmtClock(e.end),
        ((e.end - e.start) / 60).toFixed(2), e.billable ? "yes" : "no", (((e.end - e.start) / 60) * rateOf(e)).toFixed(2)].join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `report-${from}-to-${to}.csv`;
    a.click();
  }

  return (
    <>
      <div className="page-head">
        <h1>Reports</h1>
        <span className="subtle">{fmtDateShort(from)} – {fmtDateShort(to)}</span>
        <div className="spacer" />
        <button className="btn btn-outline" onClick={exportCSV}><Download size={16} /> Export CSV</button>
      </div>

      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="seg">
          {([["this-week", "This week"], ["last-week", "Last week"], ["this-month", "This month"], ["last-30", "Last 30 days"]] as [Range, string][]).map(([k, l]) => (
            <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>
          ))}
        </div>
        <select className="select" style={{ width: 170 }} value={memberF} onChange={(e) => setMemberF(e.target.value)}>
          <option value="">All members</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="select" style={{ width: 170 }} value={projectF} onChange={(e) => setProjectF(e.target.value)}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label className="checkbox"><input type="checkbox" checked={billableOnly} onChange={(e) => setBillableOnly(e.target.checked)} /> Billable only</label>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Tile label="Total time" value={fmtDuration(total)} />
        <Tile label="Billable time" value={fmtDuration(billable)} sub={`${total ? Math.round((billable / total) * 100) : 0}% of total`} />
        <Tile label="Billable amount" value={fmtMoney(amount, workspace.currency)} />
        <Tile label="Time entries" value={rows.length} />
      </div>

      <div className="tabs">
        <button className={tab === "summary" ? "on" : ""} onClick={() => setTab("summary")}>Summary</button>
        <button className={tab === "detailed" ? "on" : ""} onClick={() => setTab("detailed")}>Detailed</button>
      </div>

      {tab === "summary" ? (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-head">
              <h2>Hours per day</h2>
              <div className="toolbar">
                <span className="subtle">Group by</span>
                <select className="select" style={{ width: 140 }} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
                  <option value="project">Project</option><option value="client">Client</option>
                  <option value="member">Member</option><option value="task">Task</option><option value="tag">Tag</option>
                </select>
              </div>
            </div>
            <div className="card-pad">
              <StackedBars labels={days.map((d) => days.length > 10 ? d.slice(8) : fmtDateShort(d))} series={series} data={chartData} />
            </div>
          </div>
          <div className="grid grid-2">
            <div className="card">
              <div className="card-head"><h2>By {group}</h2></div>
              <div className="card-pad">
                <HBars rows={groups.slice(0, 10).map(([k, g], i) => ({ label: nameOf(k), value: g.min, color: colorOf(k, i) }))} />
              </div>
            </div>
            <div className="card">
              <div className="table-scroll"><table className="table">
                <thead><tr><th>{group}</th><th className="num">Hours</th><th className="num">Billable</th><th className="num">Amount</th><th className="num">%</th></tr></thead>
                <tbody>
                  {groups.map(([k, g], i) => (
                    <tr key={k}>
                      <td><span className="proj"><span className="dot-sm" style={{ background: colorOf(k, i) }} />{nameOf(k)}</span></td>
                      <td className="num">{fmtDuration(g.min)}</td>
                      <td className="num">{fmtDuration(g.bill)}</td>
                      <td className="num">{fmtMoney(g.amount, workspace.currency)}</td>
                      <td className="num">{total ? Math.round((g.min / total) * 100) : 0}%</td>
                    </tr>
                  ))}
                  {!groups.length && <tr><td colSpan={5} className="empty">No data</td></tr>}
                </tbody>
              </table></div>
            </div>
          </div>
        </>
      ) : (
        <div className="card">
          <div className="table-scroll"><table className="table">
            <thead><tr><th>Date</th><th>Member</th><th>Description</th><th>Project</th><th className="num">Time</th><th className="num">Duration</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {[...rows].sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start).slice(0, 200).map((e) => {
                const p = projectById(e.projectId);
                return (
                  <tr key={e.id}>
                    <td className="num">{fmtDateShort(e.date)}</td>
                    <td><span className="proj"><Avatar member={memberById(e.memberId)} />{memberById(e.memberId)?.name}</span></td>
                    <td>{taskById(e.taskId) && <span className="task-key" style={{ marginRight: 6 }}>{taskById(e.taskId)!.key}</span>}{e.description}</td>
                    <td>{p ? <span className="proj"><span className="dot-sm" style={{ background: p.color }} />{p.name}</span> : <span className="muted">—</span>}</td>
                    <td className="num">{fmtClock(e.start)}–{fmtClock(e.end)}</td>
                    <td className="num">{fmtDuration(e.end - e.start)}</td>
                    <td className="num">{e.billable ? fmtMoney(((e.end - e.start) / 60) * rateOf(e), workspace.currency) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          {rows.length > 200 && <div className="muted" style={{ padding: 12 }}>Showing first 200 of {rows.length} entries — export CSV for all.</div>}
        </div>
      )}
    </>
  );
}
