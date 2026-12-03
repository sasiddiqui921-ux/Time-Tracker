"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Clock3 } from "lucide-react";
import { useStore } from "@/lib/store";
import Sidebar from "./Sidebar";

const PUBLIC = ["/login", "/register", "/accept-invite"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { status, notice, retry, logout } = useStore();
  const path = usePathname() ?? "";
  const router = useRouter();
  const isPublic = PUBLIC.some((p) => path.startsWith(p));
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (status === "anon" && !isPublic) router.replace("/login");
    if (status === "ready" && isPublic) router.replace("/time");
  }, [status, isPublic, router]);

  // close the phone menu after navigating
  useEffect(() => setMenuOpen(false), [path]);

  const toast = notice ? <div className="toast" role="status">{notice}</div> : null;

  if (status === "offline") {
    return (
      <div className="auth-wrap">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <h1>Can't reach the server</h1>
          <p className="subtle">Check your internet connection and try again. You're still signed in.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 18 }}>
            <button className="btn btn-primary" onClick={retry}>Retry</button>
            <button className="btn btn-outline" onClick={logout}>Log out</button>
          </div>
        </div>
      </div>
    );
  }
  if (status === "loading" || (status === "anon" && !isPublic) || (status === "ready" && isPublic)) {
    return <div className="empty" style={{ paddingTop: 120 }}>Loading…</div>;
  }
  if (isPublic) return <>{children}{toast}</>;
  return (
    <div className="shell">
      <header className="mobile-bar">
        <button className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
        <div className="brand-logo" style={{ width: 24, height: 24 }}><Clock3 size={14} /></div>
        TimeTrack
      </header>
      <div className={`sidebar-backdrop ${menuOpen ? "open" : ""}`} onClick={() => setMenuOpen(false)} />
      <Sidebar open={menuOpen} />
      <main className="main">{children}</main>
      {toast}
    </div>
  );
}
