"use client";
import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import type { Workspace } from "@/lib/admin-workspaces";

export type TransitionStep = "handoff" | "verify" | "open";
const STEPS: { id: TransitionStep; label: string }[] = [
  { id: "handoff", label: "Handing over session" },
  { id: "verify", label: "Verifying access" },
  { id: "open", label: "Opening workspace" },
];

/** Full-screen hand-off screen shown while moving between the ICSE and CBSE workspaces. */
export default function WorkspaceTransition({ from, to, step, title, detail, children }: {
  from: Workspace; to: Workspace; step: TransitionStep; title?: string; detail?: string; children?: ReactNode;
}) {
  const reached = STEPS.findIndex(s => s.id === step);
  const style = { "--from-accent": from.accent, "--to-accent": to.accent, "--admin-accent": to.accent } as CSSProperties;
  return <div className="admin-root admin-transition" role="status" aria-live="polite" style={style}>
    <div className="admin-transition-card">
      <div className="admin-transition-marks" aria-hidden>
        <span className="admin-transition-mark dim" style={{ "--ws-accent": from.accent } as CSSProperties}>{from.short}</span>
        <span className="admin-transition-track"><i /></span>
        <span className="admin-transition-mark" style={{ "--ws-accent": to.accent } as CSSProperties}>{to.short}</span>
      </div>
      <div className="admin-larp" aria-label="Heads up, Larper. You can LARP more now.">
        <span>Heads up, Larper</span>
        <strong>You can LARP more now</strong>
      </div>
      <div className="admin-eyebrow">Switching workspace</div>
      <h1>{title ?? `Opening ${to.name}`}</h1>
      <p>{detail ?? `${from.name} → ${to.name} · ${to.tagline}`}</p>
      {!children && <div className="admin-transition-progress"><i key={step} /></div>}
      <div className="admin-transition-steps">
        {STEPS.map((s, index) => <span key={s.id} className={index <= reached ? "done" : ""}>{index < reached ? <Check size={12} /> : <i style={{ width: 5, height: 5, borderRadius: 9, background: "currentColor" }} />}{s.label}</span>)}
      </div>
      {children}
    </div>
  </div>;
}
