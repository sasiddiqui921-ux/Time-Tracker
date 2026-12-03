"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { SERIES, addDays, fmtClock, fmtDateLong, fmtDuration, fmtWeekday, startOfWeek, todayISO } from "@/lib/utils";
import Timeline from "@/components/Timeline";
import { Ring } from "@/components/charts";
import { Avatar, Tile } from "@/components/ui";

// sequential blue ramp, light -> dark
const RAMP = ["#eef2f8", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#0f4a96"];
const level = (v: number) => (v <= 0 ? RAMP[0] : RAMP[Math.min(6, 1 + Math.floor(v / 17))]);

export default function ActivityPage() {
  const { entries, members, teams, currentUserId, memberById, isAdmin, ensureEntriesFrom, workspace } = useStore();
  // Admins see everyone; managers see the teams they manage; everyone sees themself.
  const managed = isAdmin ? teams : teams.filter((t) => t.managerId === currentUserId);
  const visibleIds = new Set([currentUserId, ...managed.flatMap((t) => t.memberIds)]);
  const people = members.filter((m) => m.status !== "invited" && (isAdmin || visibleIds.has(m.id)));
  const goTo = (d: string) => { setDate(d); ensureEntriesFrom(d); };
  const [memberId, setMemberId] = useState(currentUserId);
  const [date, setDate] = useState(todayISO());
  const [hover, setHover] = useState<number | null>(null);

  const day = useMemo(() => entries.filter((e) => e.memberId === memberId && e.date === date), [entries, memberId, date]);
  const slots = day.filter((e) => !e.isBreak).flatMap((e) => e.activity ?? []);
  const hasData = slots.length > 0;
  const avg = slots.length ? slots.reduce((s, x) => s + x.level, 0) / slots.length : 0;
  const worked = day.filter((e) => !e.isBreak).reduce((s, e) => s + e.end - e.start, 0);
  const active = slots.reduce((s, x) => s + (x.level / 100) * 10, 0);

  const hours = Array.from({ length: 24 }, (_, h) => {
    const hs = slots.filter((s) => Math.floor(s.start / 60) === h);
    return { h, avg: hs.length ? hs.reduce((s, x) => s + x.level, 0) / hs.length : 0, n: hs.length };
  }).filter((x) => x.h >= 7 && x.h <= 20);

  const weekStart = startOfWeek(date);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const heat = people.filter((m) => m.active).map((m) => ({
    m,
    vals: week.map((d) => {
      const s = entries.filter((e) => e.memberId === m.id && e.date === d && !e.isBreak).flatMap((e) => e.activity ?? []);
      return s.length ? Math.round(s.reduce((a, x) => a + x.level, 0) / s.length) : 0;
    }),
  }));

  return (
    <>
      <div className="page-head">
        <h1>Activity</h1>
        <select className="select" style={{ width: 200 }} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
          {people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <div className="spacer" />
        <div className="date-nav" style={{ fontSize: 16 }}>
          <span className="label">{date === todayISO() ? "Today" : fmtDateLong(date)}</span>
          <button className="icon-btn" onClick={() => goTo(addDays(date, -1))} aria-label="Previous day"><ChevronLeft size={20} /></button>
          <button className="icon-btn" onClick={() => goTo(addDays(date, 1))} disabled={date >= todayISO()} aria-label="Next day"><ChevronRight size={20} /></button>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <div className="card card-pad" style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {hasData ? <Ring value={avg / 100} label="Average activity" /> : <div className="stat-value muted" style={{ width: 96, textAlign: "center" }}>—</div>}
          <div><div className="stat-label">Average activity</div><div className="subtle" style={{ fontSize: 12 }}>{hasData ? "keyboard & mouse" : "no activity recorded"}</div></div>
        </div>
        <Tile label="Tracked time" value={fmtDuration(worked)} />
        <Tile label="Active time" value={hasData ? fmtDuration(active) : "—"} sub="estimated from activity level" />
        <Tile label="Entries" value={day.filter((e) => !e.isBreak).length} />
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15 }}>{memberById(memberId)?.name} — day timeline</h2>
        <Timeline entries={day} />
      </div>

      {!hasData && (
        <div className="card card-pad muted" style={{ marginBottom: 16, fontSize: 13 }}>
          No activity levels were recorded for this day. Activity is sent by a desktop tracker to
          <code> POST /api/time-entries/:id/activity</code>{workspace.trackActivity ? "" : " (activity tracking is turned off in Settings)"}.
        </div>
      )}
      <div style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-head"><h2>Activity by hour</h2><span className="muted" style={{ fontSize: 12 }}>avg. % per hour</span></div>
          <div className="card-pad">
            <div className="chart-wrap">
              <div className="chart-bars" style={{ height: 180 }}>
                {[25, 50, 75, 100].map((t) => <div key={t} className="chart-gridline" style={{ bottom: `${t}%` }}><span>{t}%</span></div>)}
                {hours.map((x, i) => (
                  <div key={x.h} className="chart-col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                    {x.avg > 0 && <div className="chart-seg" style={{ height: `${x.avg}%`, background: SERIES[0], borderRadius: "4px 4px 0 0" }} />}
                    {hover === i && x.n > 0 && (
                      <div className="tooltip" style={{ bottom: `calc(${x.avg}% + 8px)` }}>
                        {fmtClock(x.h * 60)}–{fmtClock(x.h * 60 + 60)} <b style={{ marginLeft: 8 }}>{Math.round(x.avg)}%</b>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="chart-xlabels">{hours.map((x) => <div key={x.h}>{x.h}</div>)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Team activity this week</h2>
          <div className="legend" style={{ margin: 0 }}>
            <span>Low</span>{RAMP.slice(1).map((c) => <i key={c} style={{ background: c, width: 16, height: 10 }} />)}<span>High</span>
          </div>
        </div>
        <div className="card-pad">
          <div className="heat-scroll"><div className="heat" style={{ gridTemplateColumns: "minmax(120px, 180px) repeat(7, minmax(44px, 1fr))" }}>
            <div />
            {week.map((d) => <div key={d} className="muted" style={{ fontSize: 12, textAlign: "center", height: "auto" }}>{fmtWeekday(d)}</div>)}
            {heat.map(({ m, vals }) => (
              <Fragment key={m.id}>
                <div className="proj" style={{ height: 30, fontSize: 13 }}><Avatar member={m} />{m.name}</div>
                {vals.map((v, i) => (
                  <div key={`${m.id}-${i}`} title={`${m.name}, ${fmtWeekday(week[i])}: ${v ? v + "%" : "no activity"}`}
                    style={{ background: level(v), height: 30, display: "grid", placeItems: "center", fontSize: 11, color: v > 60 ? "#fff" : "#191919" }}>
                    {v ? `${v}%` : ""}
                  </div>
                ))}
              </Fragment>
            ))}
          </div></div>
        </div>
      </div>
    </>
  );
}
