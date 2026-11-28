"use client";
import { useEffect, useState } from "react";
import { CURRENT_WORKSPACE, WORKSPACES, isWorkspaceId, otherWorkspace } from "@/lib/admin-workspaces";
import WorkspaceTransition, { type TransitionStep } from "../admin/WorkspaceTransition";

/**
 * Receives a hand-off from the other admin workspace. The pass arrives in the
 * URL fragment, is removed from the address bar straight away, and is
 * exchanged for this workspace's admin session.
 */
export default function AdminSwitchLanding() {
  const [step, setStep] = useState<TransitionStep>("verify");
  const [error, setError] = useState("");
  const [fromId, setFromId] = useState(otherWorkspace().id);

  useEffect(() => {
    const token = window.location.hash.slice(1);
    const from = new URLSearchParams(window.location.search).get("from");
    if (isWorkspaceId(from) && from !== CURRENT_WORKSPACE) setFromId(from);
    window.history.replaceState(null, "", "/admin-switch");
    if (!token) { setError("This switch link is incomplete. Sign in to continue."); return; }

    const started = Date.now();
    fetch("/api/admin/switch/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? "Could not verify the switch");
        setStep("open");
        await new Promise(resolve => setTimeout(resolve, Math.max(0, 1300 - (Date.now() - started))));
        window.location.replace("/admin");
      })
      .catch(err => setError(err instanceof Error ? err.message : "Could not verify the switch"));
  }, []);

  const here = WORKSPACES[CURRENT_WORKSPACE];
  const from = WORKSPACES[fromId];
  return error
    ? <WorkspaceTransition from={from} to={here} step="handoff" title="Sign in to continue" detail={error}>
        <a className="admin-button primary" href="/admin">Sign in to {here.name}</a>
      </WorkspaceTransition>
    : <WorkspaceTransition from={from} to={here} step={step} />;
}
