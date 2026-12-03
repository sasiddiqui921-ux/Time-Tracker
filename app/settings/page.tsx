"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Workspace } from "@/lib/types";
import { Field, useToast } from "@/components/ui";

export default function SettingsPage() {
  const { workspace, setWorkspace, resetDemo, me, update } = useStore();
  const [f, setF] = useState<Workspace>(workspace);
  const [profile, setProfile] = useState({ name: me.name, email: me.email, title: me.title });
  const [tab, setTab] = useState<"workspace" | "profile" | "tracking">("workspace");
  const toast = useToast();
  const set = <K extends keyof Workspace>(k: K, v: Workspace[K]) => setF((x) => ({ ...x, [k]: v }));

  function save() {
    setWorkspace(f);
    update("members", me.id, profile);
    toast.show("Settings saved");
  }

  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={save}>Save changes</button>
      </div>
      <div className="tabs">
        <button className={tab === "workspace" ? "on" : ""} onClick={() => setTab("workspace")}>Workspace</button>
        <button className={tab === "tracking" ? "on" : ""} onClick={() => setTab("tracking")}>Time tracking</button>
        <button className={tab === "profile" ? "on" : ""} onClick={() => setTab("profile")}>My profile</button>
      </div>

      <div className="card card-pad" style={{ maxWidth: 720 }}>
        {tab === "workspace" && (
          <div className="form-grid">
            <Field label="Workspace name" full><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Currency">
              <select className="select" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                {["USD", "EUR", "GBP", "INR", "CAD", "AUD"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="First day of week">
              <select className="select" value={f.weekStart} onChange={(e) => set("weekStart", e.target.value as Workspace["weekStart"])}>
                <option>Monday</option><option>Sunday</option>
              </select>
            </Field>
            <Field label="Time format">
              <select className="select" value={f.timeFormat} onChange={(e) => set("timeFormat", e.target.value as Workspace["timeFormat"])}>
                <option value="24h">24-hour (16:00)</option><option value="12h">12-hour (4:00 PM)</option>
              </select>
            </Field>
            <Field label="Duration format">
              <select className="select" value={f.durationFormat} onChange={(e) => set("durationFormat", e.target.value as Workspace["durationFormat"])}>
                <option value="h min">2 h 30 min</option><option value="decimal">2.50</option>
              </select>
            </Field>
          </div>
        )}
        {tab === "tracking" && (
          <div className="form-grid">
            <Field label="Lock time entries older than (days)">
              <input type="number" min={0} className="input" value={f.lockAfterDays} onChange={(e) => set("lockAfterDays", Number(e.target.value))} />
            </Field>
            <div />
            <div className="full"><label className="checkbox"><input type="checkbox" checked={f.requireProject} onChange={(e) => set("requireProject", e.target.checked)} /> Require a project for every time entry</label></div>
            <div className="full"><label className="checkbox"><input type="checkbox" checked={f.trackActivity} onChange={(e) => set("trackActivity", e.target.checked)} /> Track keyboard & mouse activity levels</label></div>
          </div>
        )}
        {tab === "profile" && (
          <div className="form-grid">
            <Field label="Full name"><input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
            <Field label="Job title"><input className="input" value={profile.title} onChange={(e) => setProfile({ ...profile, title: e.target.value })} /></Field>
            <Field label="Email" full><input className="input" type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></Field>
          </div>
        )}
      </div>

      <div className="card card-pad" style={{ maxWidth: 720, marginTop: 16, borderColor: "#f5c2c2" }}>
        <h2 style={{ fontSize: 15, marginBottom: 6 }}>Demo data</h2>
        <p className="subtle" style={{ marginTop: 0 }}>All data lives in your browser (localStorage). Reset to restore the original dummy data.</p>
        <button className="btn btn-danger" onClick={() => { resetDemo(); toast.show("Demo data reset"); setTimeout(() => location.reload(), 400); }}>Reset demo data</button>
      </div>
      {toast.node}
    </>
  );
}
