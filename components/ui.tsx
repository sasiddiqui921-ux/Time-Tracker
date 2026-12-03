"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Member, Project, TaskStatus } from "@/lib/types";
import { initials } from "@/lib/utils";

export function Avatar({ member, size }: { member?: Member; size?: "lg" }) {
  if (!member) return <span className="avatar" style={{ background: "#9aa1aa" }}>?</span>;
  return (
    <span className={`avatar ${size === "lg" ? "avatar-lg" : ""}`} style={{ background: member.color }} title={member.name}>
      {initials(member.name)}
    </span>
  );
}

export function AvatarStack({ list, max = 4 }: { list: (Member | undefined)[]; max?: number }) {
  const shown = list.filter(Boolean).slice(0, max) as Member[];
  const rest = list.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((m) => <Avatar key={m.id} member={m} />)}
      {rest > 0 && <span className="avatar" style={{ background: "#c2c7cf" }}>+{rest}</span>}
    </span>
  );
}

export function ProjectLabel({ project }: { project?: Project }) {
  if (!project) return <span className="muted">No project</span>;
  return (
    <span className="proj">
      <span className="dot" style={{ background: project.color, width: 18, height: 18 }} />
      {project.name}
    </span>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cls = status === "Done" ? "status-done" : status === "In Progress" ? "status-progress" : "status-open";
  const sym = status === "Done" ? "✓" : status === "In Progress" ? "◐" : "○";
  return <span className={`status ${cls}`}>{sym} {status}</span>;
}

export function Modal({
  title, onClose, children, footer, wide,
}: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 760 } : undefined} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Dropdown({
  trigger, children, align = "left",
}: { trigger: (open: boolean) => React.ReactNode; children: (close: () => void) => React.ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  return (
    <div className="dropdown" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger(open)}</div>
      {open && <div className={`dropdown-menu ${align === "right" ? "right" : ""}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);
  return { show: setMsg, node: msg ? <div className="toast">{msg}</div> : null };
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`progress ${value > max && max > 0 ? "over" : ""}`} title={`${Math.round((value / (max || 1)) * 100)}%`}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card card-pad tile">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="delta">{sub}</div>}
    </div>
  );
}

export function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={`field ${full ? "full" : ""}`}>
      <label>{label}</label>
      {children}
    </div>
  );
}
