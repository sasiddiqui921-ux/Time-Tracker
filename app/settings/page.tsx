"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { api } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { Field, useToast } from "@/components/ui";

const TIMEZONES: string[] = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"];

export default function SettingsPage() {
  const { workspace, setWorkspace, me, updateProfile, isAdmin } = useStore();
  const [f, setF] = useState<Workspace>(workspace);
  const [profile, setProfile] = useState({ name: me.name, email: me.email, title: me.title });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [tab, setTab] = useState<"workspace" | "tracking" | "profile">(isAdmin ? "workspace" : "profile");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof Workspace>(k: K, v: Workspace[K]) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    setBusy(true);
    const ok = tab === "profile" ? await updateProfile(profile) : await setWorkspace(f);
    setBusy(false);
    if (ok) toast.show("Settings saved");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("POST", "/auth/change-password", pw);
      setPw({ currentPassword: "", newPassword: "" });
      toast.show("Password changed");
    } catch (err) {
      toast.show((err as Error).message);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </div>
      <div className="tabs">
        {isAdmin && <button className={tab === "workspace" ? "on" : ""} onClick={() => setTab("workspace")}>Workspace</button>}
        {isAdmin && <button className={tab === "tracking" ? "on" : ""} onClick={() => setTab("tracking")}>Time tracking</button>}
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
            <Field label="Timezone (for reports and day boundaries)">
              <select className="select" value={f.timezone} onChange={(e) => set("timezone", e.target.value)}>
                {!TIMEZONES.includes(f.timezone) && <option>{f.timezone}</option>}
                {TIMEZONES.map((z) => <option key={z}>{z}</option>)}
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
            <Field label="Lock time entries older than (days, 0 = never)">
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

      {tab === "profile" && (
        <form className="card card-pad" style={{ maxWidth: 720, marginTop: 16 }} onSubmit={changePassword}>
          <h2 style={{ fontSize: 15, marginBottom: 12 }}>Change password</h2>
          <div className="form-grid">
            <Field label="Current password"><input className="input" type="password" required autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
            <Field label="New password (min. 8 characters)"><input className="input" type="password" required minLength={8} autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          </div>
          <button className="btn btn-outline" style={{ marginTop: 14 }}>Change password</button>
        </form>
      )}
      {toast.node}
    </>
  );
}
