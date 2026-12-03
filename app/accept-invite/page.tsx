"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import AuthCard from "@/components/AuthCard";
import { Field } from "@/components/ui";

function AcceptInvite() {
  const { acceptInvite } = useStore();
  const token = useSearchParams()?.get("token") ?? "";
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(token ? null : "This invite link is missing its token. Ask your admin for a new link.");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Password must be at least 8 characters");
    setBusy(true);
    setError(await acceptInvite(token, password, name.trim() || undefined));
    setBusy(false);
  }

  return (
    <AuthCard title="Join your team" subtitle="Set a password to activate your account." error={error}
      footer={<>Already joined? <Link href="/login">Log in</Link></>}>
      <form onSubmit={submit}>
        <Field label="Your name (optional — keeps the name your admin entered)"><input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Password (min. 8 characters)"><input className="input" type="password" required minLength={8} autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn btn-primary" disabled={busy || !token}>{busy ? "Joining…" : "Join workspace"}</button>
      </form>
    </AuthCard>
  );
}

export default function AcceptInvitePage() {
  return <Suspense><AcceptInvite /></Suspense>;
}
