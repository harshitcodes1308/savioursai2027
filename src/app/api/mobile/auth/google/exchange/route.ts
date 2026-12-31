import { NextRequest } from "next/server";
import { z } from "zod";
import { checkRateLimitAsync, GOOGLE_AUTH_RATE_LIMIT } from "@/lib/api-rate-limit";
import { exchangeMobileGoogleTicket } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";

const schema = z.object({
  ticket: z.string().max(64),
  codeVerifier: z.string().max(128),
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return mobileJson({ error: "Invalid Google sign-in ticket." }, 400);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
  const limit = await checkRateLimitAsync(`mobile-google-exchange:${ip}`, GOOGLE_AUTH_RATE_LIMIT);
  if (!limit.allowed) return mobileJson({ error: "Too many attempts. Please try again later." }, 429);

  const credentials = await exchangeMobileGoogleTicket(parsed.data.ticket, parsed.data.codeVerifier);
  if (!credentials) return mobileJson({ error: "Google sign-in expired. Please try again." }, 401);
  return mobileJson(credentials);
}
