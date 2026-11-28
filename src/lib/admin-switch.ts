import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { CURRENT_WORKSPACE, type WorkspaceId } from "@/lib/admin-workspaces";

/**
 * One-minute hand-off pass between the ICSE and CBSE admin workspaces.
 * Both apps must share the same ADMIN_SWITCH_SECRET; without it the switcher
 * simply opens the other workspace's sign-in page.
 */
const PURPOSE = "admin-workspace-switch";
const TTL_SECONDS = 60;

function switchSecret() {
  const secret = process.env.ADMIN_SWITCH_SECRET;
  return secret && secret.length >= 32 ? new TextEncoder().encode(secret) : null;
}

export const switchConfigured = () => switchSecret() !== null;

export async function issueSwitchToken(email: string, target: WorkspaceId): Promise<string | null> {
  const secret = switchSecret();
  if (!secret) return null;
  return new SignJWT({ email, purpose: PURPOSE })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(CURRENT_WORKSPACE)
    .setAudience(target)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(secret);
}

/** Returns the admin email in a pass addressed to this workspace, or null. */
export async function verifySwitchToken(token: string): Promise<string | null> {
  const secret = switchSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"], audience: CURRENT_WORKSPACE });
    return payload.purpose === PURPOSE && typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}
