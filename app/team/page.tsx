"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { addDays, fmtClock, fmtDuration, fmtWeekday, startOfWeek, todayISO } from "@/lib/utils";
import { Avatar, Tile } from "@/components/ui";

export default function TeamPage() {
  const { members, teams, entries, timer, liveTimers, currentUserId, taskById, projectById, isAdmin } = useStore();
  const [teamId, setTeamId] = useState("");
  const today = todayISO();
  const weekStart = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // Admins see everyone; managers see the teams they manage; everyone sees themself.
  const myTeams = isAdmin ? teams : teams.filter((t) => t.managerId === currentUserId);
  const visible = new Set([currentUserId, ...myTeams.flatMap((t) => t.memberIds)]);
  const list = members.filter((m) => m.active && m.status !== "invited" && (isAdmin || visible.has(m.id)) && (!teamId || teams.find((t) => t.id === teamId)?.memberIds.includes(m.id)));

  const stats = useMemo(() => {
    const r: Record<string, { today: number; week: number; perDay: number[]; last?: (typeof entries)[number] }> = {};
    for (const m of list) {
      const mine = entries.filter((e) => e.memberId === m.id && !e.isBreak);
      const todays = mine.filter((e) => e.date === today).sort((a, b) => b.end - a.end);
      r[m.id] = {
        today: todays.reduce((s, e) => s + e.end - e.start, 0),
        week: mine.filter((e) => e.date >= weekStart).reduce((s, e) => s + e.end - e.start, 0),
        perDay: days.map((d) => mine.filter((e) => e.date === d).reduce((s, e) => s + e.end - e.start, 0)),
        last: todays[0],
      };
    }
    return r;
  }, [list, entries, today, weekStart, days]);

  function liveFor(id: string) {
    const t = id === currentUserId ? timer : liveTimers[id];
    if (!t) return null;
    return { taskTitle: t.description || taskById(t.taskId)?.title || "", projectId: t.projectId, since: new Date(t.startedAt) };
  }

  const working = list.filter((m) => liveFor(m.id)).length;
  const teamToday = list.reduce((s, m) => s + (stats[m.id]?.today ?? 0), 0);
  const teamWeek = list.reduce((s, m) => s + (stats[m.id]?.week ?? 0), 0);

  return (
    <>
      <div className="page-head">
        <h1>Team</h1>
        <div className="spacer" />
        <select className="select" style={{ width: 200 }} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          <option value="">All members</option>
          {myTeams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <Tile label="Working now" value={`${working} / ${list.length}`} sub="members with a running timer" />
        <Tile label="Tracked today" value={fmtDuration(teamToday)} />
        <Tile label="Tracked this week" value={fmtDuration(teamWeek)} />
        <Tile label="Avg. per member (week)" value={fmtDuration(list.length ? teamWeek / list.length : 0)} />
      </div>

      <div className="card">
        <div className="table-scroll"><table className="table">
          <thead>
            <tr><th>Member</th><th>Status</th><th>Current / last activity</th><th>This week</th><th className="num">Today</th><th className="num">Week</th></tr>
          </thead>
          <tbody>
            {list.map((m) => {
              const s = stats[m.id];
              const live = liveFor(m.id);
              const max = Math.max(480, ...s.perDay);
              const lastTask = s.last ? taskById(s.last.taskId) : undefined;
              return (
                <tr key={m.id}>
                  <td>
                    <span className="proj"><Avatar member={m} /><span><div>{m.name}{m.id === currentUserId && <span className="muted"> (you)</span>}</div><div className="muted" style={{ fontSize: 12 }}>{m.title}</div></span></span>
                  </td>
                  <td>
                    {live ? <span className="status status-live"><span className="pulse" /> Working</span>
                      : s.today > 0 ? <span className="status status-idle">● Idle</span>
                      : <span className="status status-idle">○ Offline</span>}
                  </td>
                  <td style={{ maxWidth: 280 }}>
                    {live ? (
                      <>
                        <div>{live.taskTitle || "(no description)"}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {projectById(live.projectId)?.name ?? "No project"} · since {fmtClock(live.since.getHours() * 60 + live.since.getMinutes())}
                        </div>
                      </>
                    ) : s.last ? (
                      <>
                        <div className="subtle">{lastTask?.title ?? s.last.description}</div>
                        <div className="muted" style={{ fontSize: 12 }}>ended at {fmtClock(s.last.end)}</div>
                      </>
                    ) : <span className="muted">No activity today</span>}
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 32 }}>
                      {s.perDay.map((v, i) => (
                        <div key={i} title={`${fmtWeekday(days[i])}: ${fmtDuration(v)}`}
                          style={{ width: 10, height: `${Math.max(2, (v / max) * 100)}%`, background: v ? m.color : "#e3e5e9", borderRadius: "3px 3px 0 0" }} />
                      ))}
                    </div>
                  </td>
                  <td className="num">{fmtDuration(s.today)}</td>
                  <td className="num"><b>{fmtDuration(s.week)}</b></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>
      <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>
        Need to edit membership? Go to <Link href="/members" className="task-key">Members</Link> or <Link href="/teams" className="task-key">Teams</Link>.
      </p>
    </>
  );
}
