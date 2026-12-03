"use client";

import { activitySlots } from "@/lib/data";
import type { TimeEntry } from "@/lib/types";
import { fmtClock, fmtDuration } from "@/lib/utils";
import { useStore } from "@/lib/store";

/** Day timeline: activity bars on top, labelled work segments below, hour axis. */
export default function Timeline({ entries, onSelect }: { entries: TimeEntry[]; onSelect?: (e: TimeEntry) => void }) {
  const { taskById } = useStore();
  if (!entries.length) {
    return <div className="empty" style={{ padding: 24 }}>No time tracked on this day</div>;
  }
  const first = Math.min(...entries.map((e) => e.start));
  const last = Math.max(...entries.map((e) => e.end));
  const from = Math.floor(first / 60) * 60 - 30;
  const to = Math.ceil(last / 60) * 60 + 30;
  const span = to - from;
  const pct = (m: number) => ((m - from) / span) * 100;
  const hours: number[] = [];
  for (let h = Math.ceil(from / 60) * 60; h <= to; h += 60) hours.push(h);
  const work = entries.filter((e) => !e.isBreak);

  return (
    <div className="timeline">
      <div className="timeline-bars">
        {work.flatMap((e) =>
          activitySlots(e).map((s) => (
            <div
              key={`${e.id}-${s.start}`}
              className="timeline-bar"
              title={`${fmtClock(s.start)} · activity ${s.level}%`}
              style={{
                left: `${pct(s.start)}%`,
                width: `calc(${(Math.min(10, e.end - s.start) / span) * 100}% - 2px)`,
                height: `${s.level}%`,
              }}
            />
          )),
        )}
      </div>
      <div className="timeline-track">
        {work.map((e) => {
          const t = taskById(e.taskId);
          return (
            <div
              key={e.id}
              className="timeline-seg"
              style={{ left: `${pct(e.start)}%`, width: `${((e.end - e.start) / span) * 100}%`, cursor: onSelect ? "pointer" : "default" }}
              title={`${t?.title ?? e.description} · ${fmtClock(e.start)}–${fmtClock(e.end)} (${fmtDuration(e.end - e.start)})`}
              onClick={() => onSelect?.(e)}
            >
              {t?.title ?? e.description}
            </div>
          );
        })}
      </div>
      <div className="timeline-axis">
        {hours.map((h) => (
          <div key={h} className="timeline-tick" style={{ left: `${pct(h)}%` }}>{fmtClock(h)}</div>
        ))}
      </div>
    </div>
  );
}
