"use client";

import { Clock3 } from "lucide-react";

export default function AuthCard({ title, subtitle, error, children, footer }: {
  title: string; subtitle?: string; error?: string | null; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-logo"><Clock3 size={16} /></div>
          TimeTrack
        </div>
        <h1>{title}</h1>
        {subtitle && <div className="subtle">{subtitle}</div>}
        {error && <div className="auth-error" style={{ marginTop: 16 }} role="alert">{error}</div>}
        {children}
        {footer && <div className="auth-foot">{footer}</div>}
      </div>
    </div>
  );
}
