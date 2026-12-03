"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import AuthCard from "@/components/AuthCard";
import { Field } from "@/components/ui";

export default function RegisterPage() {
  const { register } = useStore();
  const [f, setF] = useState({ workspaceName: "", name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    setError(await register(f.workspaceName, f.name, f.email, f.password));
    setBusy(false);
  }

  return (
    <AuthCard title="Create your workspace" subtitle="You'll be the owner and can invite your team." error={error}
      footer={<>Already have an account? <Link href="/login">Log in</Link></>}>
      <form onSubmit={submit}>
        <Field label="Company / workspace name"><input className="input" required autoFocus value={f.workspaceName} onChange={(e) => setF({ ...f, workspaceName: e.target.value })} /></Field>
        <Field label="Your name"><input className="input" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password (min. 8 characters)"><input className="input" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create workspace"}</button>
      </form>
    </AuthCard>
  );
}
