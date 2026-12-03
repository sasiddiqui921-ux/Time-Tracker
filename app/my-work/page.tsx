"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Play, CalendarClock } from "lucide-react";
import { useStore } from "@/lib/store";
import { addDays, fmtDateShort, fromISO, fmtDuration, fmtWeekday, startOfWeek, todayISO } from "@/lib/utils";
import { StackedBars } from "@/components/charts";
import { Progress, StatusBadge, Tile, useToast } from "@/components/ui";

export default function MyWorkPage() {
  const { entries, tasks, projects, me, currentUserId, projectById, startTimer } = useStore();
  const toast = useToast();
  const today = todayISO();
  const weekStart = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const lastWeekStart = addDays(weekStart, -7);

  const mine = useMemo(() => entries.filter((e) => e.memberId === currentUserId && !e.isBreak), [entries, currentUserId]);
  const sum = (list: typeof mine) => list.reduce((s, e) => s + e.end - e.start, 0);

  const todayMin = sum(mine.filter((e) => e.date === today));
  const week = mine.filter((e) => e.date >= weekStart && e.date <= days[6]);
  const lastWeek = mine.filter((e) => e.date >= lastWeekStart && e.date < weekStart);
  const weekMin = sum(week);
  const billMin = sum(week.filter((e) => e.billable));
  const myTasks = tasks.filter((t) => t.assigneeId === currentUserId);
  const openTasks = myTasks.filter((t) => t.status !== "Done");

  const weekProjects = projects.filter((p) => week.some((e) => e.projectId === p.id));
  const chartData = days.map((d) => {
    const rec: Record<string, number> = {};
    week.filter((e) => e.date === d).forEach((e) => { const k = e.projectId ?? "none"; rec[k] = (rec[k] ?? 0) + e.end - e.start; });
    return rec;
  });
  const series = [...weekProjects.map((p) => ({ key: p.id, name: p.name, color: p.color })),
    ...(week.some((e) => !e.projectId) ? [{ key: "none", name: "No project", color: "#9aa1aa" }] : [])];

  const spentByTask = (id: string) => tasks.find((t) => t.id === id)?.trackedMin ?? 0; // all-time, from the API
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const diff = weekMin - sum(lastWeek);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greet}, {me.name.split(" ")[0]}</h1>
          <div className="subtle" style={{ marginTop: 4 }}>Here’s an overview of your work this week ({fmtDateShort(weekStart)} – {fmtDateShort(days[6])}).</div>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Tile label="Today" value={fmtDuration(todayMin)} sub={`${Math.round((todayMin / 480) * 100)}% of 8 h goal`} />
        <Tile label="This week" value={fmtDuration(weekMin)}
          sub={<span style={{ color: diff >= 0 ? "var(--good-text)" : "var(--danger)" }}>{diff >= 0 ? "▲" : "▼"} {fmtDuration(Math.abs(diff))} vs. last week</span>} />
        <Tile label="Billable this week" value={fmtDuration(billMin)} sub={`${weekMin ? Math.round((billMin / weekMin) * 100) : 0}% of tracked time`} />
        <Tile label="Open tasks" value={openTasks.length} sub={`${myTasks.filter((t) => t.status === "Done").length} done`} />
      </div>

      <div className="grid grid-split" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-head"><h2>Hours this week by project</h2></div>
          <div className="card-pad">
            <StackedBars labels={days.map((d) => `${fmtWeekday(d)} ${fmtDateShort(d).split(" ")[1]}`)} series={series} data={chartData} />
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Upcoming deadlines</h2><CalendarClock size={18} className="muted" /></div>
          {openTasks.filter((t) => t.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5).map((t) => {
            const daysLeft = Math.round((fromISO(t.dueDate).getTime() - fromISO(today).getTime()) / 86400000);
            return (
              <div key={t.id} className="list-row">
                <span className="dot-sm" style={{ background: projectById(t.projectId)?.color }} />
                <span className="grow">{t.title}</span>
                <span className="muted num" style={{ color: daysLeft <= 2 ? "var(--danger)" : undefined }}>
                  {daysLeft < 0 ? `${-daysLeft}d overdue` : daysLeft === 0 ? "Today" : `in ${daysLeft}d`}
                </span>
              </div>
            );
          })}
          {!openTasks.some((t) => t.dueDate) && <div className="empty">Nothing due 🎉</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>My tasks</h2>
          <Link href="/tasks" className="btn btn-outline btn-sm">All tasks</Link>
        </div>
        <div className="table-scroll"><table className="table">
          <thead>
            <tr><th>Task</th><th>Project</th><th>Status</th><th>Due</th><th style={{ width: 200 }}>Progress</th><th className="num">Tracked</th><th></th></tr>
          </thead>
          <tbody>
            {myTasks.map((t) => {
              const p = projectById(t.projectId);
              const spent = spentByTask(t.id);
              return (
                <tr key={t.id}>
                  <td><span className="task-key" style={{ marginRight: 8 }}>{t.key}</span>{t.title}</td>
                  <td><span className="proj"><span className="dot-sm" style={{ background: p?.color }} />{p?.name}</span></td>
                  <td><StatusBadge status={t.status} /></td>
                  <td className="num">{fmtDateShort(t.dueDate)}</td>
                  <td><Progress value={spent} max={t.estimateMin} /><div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{fmtDuration(spent)} of {fmtDuration(t.estimateMin)}</div></td>
                  <td className="num">{fmtDuration(spent)}</td>
                  <td>
                    <button className="icon-btn" title="Start timer" disabled={t.status === "Done"} onClick={async () => {
                      if (!(await startTimer({ description: t.title, taskId: t.id, projectId: t.projectId, tagIds: t.tagIds }))) return;
                      toast.show(`Timer started: ${t.title}`);
                    }}>
                      <Play size={14} fill="currentColor" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>
      {toast.node}
    </>
  );
}
