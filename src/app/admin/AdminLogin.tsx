"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { CURRENT_WORKSPACE, WORKSPACES } from "@/lib/admin-workspaces";
export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError("");
    let response: Response;
    try {
      response = await fetch("/api/admin/login", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), password }) });
    } catch {
      setError("Couldn't reach the server. Check your internet connection and try again.");
      setLoading(false);
      return;
    }
    // Read as text first so an HTML error page isn't reported as a connection failure.
    const raw = await response.text().catch(() => "");
    let data: { error?: string } = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { /* non-JSON response */ }
    if (!response.ok) {
      setError(data.error ?? `Sign-in failed (server error ${response.status}). Please try again in a minute.`);
      setLoading(false);
      return;
    }
    try { localStorage.removeItem("admin-token"); } catch { /* storage blocked */ }
    setLoading(false);
    router.refresh();
  };
  const workspace = WORKSPACES[CURRENT_WORKSPACE];
  return <div className="admin-root admin-login" style={{ "--admin-accent": workspace.accent } as CSSProperties}><form onSubmit={submit} className="admin-login-card">
    <div className="admin-brand"><span className="admin-brand-mark">S</span><span>Saviours AI<small>ADMIN · {workspace.short}</small></span></div>
    <div><div className="admin-eyebrow">Restricted access</div><h1>Welcome back.</h1><p>Sign in to manage {workspace.name}.</p></div>
    {error && <div className="admin-error" role="alert">{error}</div>}
    <label>Email address<input type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label>
    <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/></label>
    <button className="admin-button primary" disabled={loading}>{loading ? "Signing in…" : "Sign in"}<ArrowRight size={16}/></button>
    <div className="admin-login-foot"><ShieldCheck size={14}/>For authorised administrators only</div>
  </form></div>;
}
