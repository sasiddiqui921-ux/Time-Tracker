"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Timer, LayoutGrid, ClipboardList, Users, BarChart3, Activity, Folder, Building2,
  Settings, UserCircle2, Shirt, Tag, ChevronDown, ChevronRight, Clock3, LogOut,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar } from "./ui";

const groups = [
  {
    title: null,
    items: [
      { href: "/time", label: "Time", icon: Timer },
      { href: "/my-work", label: "My Work", icon: LayoutGrid },
      { href: "/tasks", label: "Tasks", icon: ClipboardList },
      { href: "/team", label: "Team", icon: Users },
    ],
  },
  {
    title: "Analyze",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/activity", label: "Activity", icon: Activity },
    ],
  },
  {
    title: "Manage",
    items: [
      { href: "/projects", label: "Projects", icon: Folder },
      { href: "/clients", label: "Clients", icon: Building2, admin: true },
    ],
  },
  {
    title: "Workspace",
    items: [
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/members", label: "Members", icon: UserCircle2, admin: true },
      { href: "/teams", label: "Teams", icon: Shirt, admin: true },
      { href: "/tags", label: "Tags", icon: Tag, admin: true },
    ],
  },
];

export default function Sidebar({ open = false }: { open?: boolean }) {
  const path = usePathname() ?? "";
  const { me, workspace, timer, isAdmin, logout } = useStore();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <div className="brand">
        <div className="brand-logo"><Clock3 size={16} /></div>
        TimeTrack
      </div>
      {groups.map((g) => {
        const isCollapsed = g.title ? collapsed[g.title] : false;
        return (
          <div className="nav-group" key={g.title ?? "main"}>
            {g.title && (
              <button className="nav-heading" onClick={() => setCollapsed((c) => ({ ...c, [g.title!]: !c[g.title!] }))}>
                {g.title}
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
            )}
            {!isCollapsed &&
              g.items.filter((it) => isAdmin || !("admin" in it)).map((it) => {
                const Icon = it.icon;
                const active = path === it.href || path.startsWith(it.href + "/");
                return (
                  <Link key={it.href} href={it.href} className={`nav-link ${active ? "active" : ""}`}>
                    <Icon size={18} strokeWidth={1.6} />
                    <span style={{ flex: 1 }}>{it.label}</span>
                    {it.href === "/time" && timer && <span className="pulse" title="Timer running" />}
                  </Link>
                );
              })}
          </div>
        );
      })}
      <div className="sidebar-foot">
        <Avatar member={me} />
        <div className="meta">
          <div>{me.name}</div>
          <small>{me.role} · {workspace.name}</small>
        </div>
        <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={logout} title="Log out" aria-label="Log out"><LogOut size={16} /></button>
      </div>
    </aside>
  );
}
