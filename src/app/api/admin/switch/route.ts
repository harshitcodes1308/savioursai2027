import { NextResponse } from "next/server";
import { getAdminEmail } from "@/lib/admin-auth";
import { issueSwitchToken } from "@/lib/admin-switch";
import { CURRENT_WORKSPACE, WORKSPACES, isWorkspaceId } from "@/lib/admin-workspaces";

/**
 * POST { target } → where to send the browser to open the other workspace.
 * With a shared ADMIN_SWITCH_SECRET this carries a one-minute hand-off pass
 * in the URL fragment (never sent to servers or logged); otherwise it is the
 * other workspace's sign-in page.
 */
export async function POST(req: Request) {
  const email = await getAdminEmail();
  if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { target } = await req.json().catch(() => ({}));
  if (!isWorkspaceId(target) || target === CURRENT_WORKSPACE) {
    return NextResponse.json({ error: "Unknown workspace" }, { status: 400 });
  }

  const origin = WORKSPACES[target].origin;
  const token = await issueSwitchToken(email, target);
  const url = token
    ? `${origin}/admin-switch?from=${CURRENT_WORKSPACE}#${token}`
    : `${origin}/admin`;
  return NextResponse.json({ url, handoff: !!token }, { headers: { "Cache-Control": "no-store" } });
}
