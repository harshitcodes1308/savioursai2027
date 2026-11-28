import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_OPTIONS, createAdminToken, normalizeAdminEmail } from "@/lib/admin-auth";
import { verifySwitchToken } from "@/lib/admin-switch";
import { checkRateLimitAsync, AUTH_RATE_LIMIT } from "@/lib/api-rate-limit";

/**
 * POST { token } → signs the admin in here, using a hand-off pass issued by
 * the other workspace. The email must also be an admin of this workspace.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limit = await checkRateLimitAsync(`admin-switch:${ip}`, AUTH_RATE_LIMIT);
  if (!limit.allowed) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });

  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== "string" || token.length > 2048) {
    return NextResponse.json({ error: "Missing hand-off pass" }, { status: 400 });
  }

  const passEmail = await verifySwitchToken(token);
  const email = passEmail ? normalizeAdminEmail(passEmail) : null;
  if (!email) return NextResponse.json({ error: "This switch link has expired. Sign in to continue." }, { status: 401 });

  const res = NextResponse.json({ success: true });
  res.cookies.set("admin-token", await createAdminToken(email), ADMIN_COOKIE_OPTIONS);
  return res;
}
