"use client";

import { useState } from "react";
import { fmtDuration } from "@/lib/utils";

export interface Series {
  key: string;
  name: string;
  color: string;
}

/** Stacked column chart, values in minutes. Hover a column for a tooltip. */
export function StackedBars({
  labels, series, data, height = 200,
}: {
  labels: string[];
  series: Series[];
  data: Record<string, number>[]; // one record per label, keyed by series key
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map((d) => series.reduce((s, x) => s + (d[x.key] ?? 0), 0));
  const maxH = Math.max(60, ...totals) / 60;
  const step = maxH > 40 ? 10 : maxH > 16 ? 4 : maxH > 8 ? 2 : 1;
  const top = Math.ceil(maxH / step) * step;
  const ticks: number[] = [];
  for (let v = step; v <= top; v += step) ticks.push(v);

  return (
    <div className="chart">
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}
        </div>
      )}
      <div className="chart-wrap">
        <div className="chart-bars" style={{ height }}>
          {ticks.map((t) => (
            <div key={t} className="chart-gridline" style={{ bottom: `${(t / top) * 100}%` }}>
              <span>{t}h</span>
            </div>
          ))}
          {data.map((d, i) => (
            <div
              key={i}
              className="chart-col"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {series.map((s) => {
                const v = d[s.key] ?? 0;
                if (!v) return null;
                return <div key={s.key} className="chart-seg" style={{ height: `${(v / 60 / top) * 100}%`, background: s.color }} />;
              })}
              {hover === i && totals[i] > 0 && (
                <div className="tooltip" style={{ bottom: `calc(${(totals[i] / 60 / top) * 100}% + 8px)` }}>
                  <div style={{ marginBottom: 4, color: "#9c9c9c" }}>{labels[i]}</div>
                  {series.filter((s) => d[s.key]).map((s) => (
                    <div className="tt-row" key={s.key}>
                      <span><i className="dot-sm" style={{ background: s.color, marginRight: 6 }} />{s.name}</span>
                      <b>{fmtDuration(d[s.key])}</b>
                    </div>
                  ))}
                  {series.length > 1 && <div className="tt-row" style={{ borderTop: "1px solid #333", marginTop: 4, paddingTop: 4 }}><span>Total</span><b>{fmtDuration(totals[i])}</b></div>}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="chart-xlabels">
          {labels.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
    </div>
  );
}

/** Horizontal bars for ranking (minutes). */
export function HBars({ rows }: { rows: { label: React.ReactNode; value: number; color: string; extra?: React.ReactNode }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="empty">No data for this period</div>;
  return (
    <div>
      {rows.map((r, i) => (
        <div className="hbar-row" key={i} title={`${fmtDuration(r.value)}`}>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </div>
          <div className="num" style={{ textAlign: "right" }}>{r.extra ?? fmtDuration(r.value)}</div>
        </div>
      ))}
    </div>
  );
}

/** Ring showing a share (0..1). */
export function Ring({ value, label, color = "#257de0" }: { value: number; label: string; color?: string }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label={`${label}: ${Math.round(v * 100)}%`}>
      <circle cx="48" cy="48" r={r} fill="none" stroke="#eceef1" strokeWidth="9" />
      <circle cx="48" cy="48" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 48 48)" />
      <text x="48" y="53" textAnchor="middle" fontSize="16" fontWeight="600" fill="#191919">{Math.round(v * 100)}%</text>
    </svg>
  );
}
