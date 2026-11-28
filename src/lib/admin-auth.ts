import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

/** Primary workspace admin. */
export const ADMIN_EMAIL = "care.savioursai@gmail.com";

// Everyone allowed into the admin workspace (approved by the owner).
// Override on Vercel with a comma-separated ADMIN_EMAILS env var if the team changes.
const DEFAULT_ADMIN_EMAILS = [ADMIN_EMAIL, "me.harshit1308@gmail.com", "tripathiayush912@gmail.com"];

export function adminEmails(): string[] {
  const fromEnv = process.env.ADMIN_EMAILS?.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return fromEnv?.length ? fromEnv : DEFAULT_ADMIN_EMAILS;
}

export function normalizeAdminEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return adminEmails().includes(email) ? email : null;
}

export function adminSecret() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
  return new TextEncoder().encode(process.env.JWT_SECRET + "-admin-panel");
}

export async function verifyAdminToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, adminSecret(), { algorithms: ["HS256"] });
    return payload.role === "admin" && typeof payload.email === "string" ? normalizeAdminEmail(payload.email) : null;
  } catch { return null; }
}

export const getAdminEmail = cache(async () => {
  const token = (await cookies()).get("admin-token")?.value;
  return token ? verifyAdminToken(token) : null;
});

export async function verifyAdmin(request?: Request) {
  const authorization = request?.headers.get("Authorization");
  return authorization?.startsWith("Bearer ")
    ? !!(await verifyAdminToken(authorization.slice(7)))
    : !!(await getAdminEmail());
}

/** Signed 7-day admin session token, stored in the HttpOnly `admin-token` cookie. */
export function createAdminToken(email: string) {
  return new SignJWT({ email, role: "admin" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(adminSecret());
}

export const ADMIN_COOKIE_OPTIONS = {
  httpOnly: true, path: "/", maxAge: 60 * 60 * 24 * 7, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production",
};
