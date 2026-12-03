"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import AuthCard from "@/components/AuthCard";
import { Field } from "@/components/ui";

export default function LoginPage() {
  const { login } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(await login(email, password));
    setBusy(false);
  }

  return (
    <AuthCard title="Log in" subtitle="Welcome back" error={error}
      footer={<>New here? <Link href="/register">Create a workspace</Link></>}>
      <form onSubmit={submit}>
        <Field label="Email"><input className="input" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
    </AuthCard>
  );
}
