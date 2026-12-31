import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitAsync, GOOGLE_AUTH_RATE_LIMIT } from "@/lib/api-rate-limit";
import { normalizeReferralCode } from "@/lib/referrals";
import { mobileJson } from "@/lib/mobile-auth-http";

export async function GET(request: NextRequest) {
  const challenge = request.nextUrl.searchParams.get("code_challenge");
  if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    return mobileJson({ error: "Invalid code challenge." }, 400);
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
  const limit = await checkRateLimitAsync(`mobile-google:${ip}`, GOOGLE_AUTH_RATE_LIMIT);
  if (!limit.allowed) return mobileJson({ error: "Too many attempts. Please try again later." }, 429);

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return mobileJson({ error: "Google sign-in is not configured." }, 503);

  // Keep Google's registered redirect URI unchanged. The web callback decides
  // whether to return to the website or hand a one-time ticket to Android.
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const origin = forwardedHost
    ? `${forwardedProto || (forwardedHost.startsWith("localhost") ? "http" : "https")}://${forwardedHost}`
    : request.nextUrl.origin;
  const state = randomBytes(32).toString("hex");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  const secure = origin.startsWith("https://") ? "; Secure" : "";
  const headers = new Headers({
    Location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", `oauth-mobile-state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  headers.append("Set-Cookie", `oauth-mobile-challenge=${challenge}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  const referral = normalizeReferralCode(request.nextUrl.searchParams.get("ref"));
  if (referral) headers.append("Set-Cookie", `oauth-mobile-referral=${referral}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  return new NextResponse(null, { status: 302, headers });
}
