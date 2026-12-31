import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/auth";
import { checkRateLimitAsync, AUTH_RATE_LIMIT } from "@/lib/api-rate-limit";
import { createMobileCredentials } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";

const schema = z.object({
  email: z.email().max(320),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return mobileJson({ error: "Enter a valid email and password." }, 400);

  const email = parsed.data.email.trim().toLowerCase();
  const limit = await checkRateLimitAsync(`mobile-login:${email}`, AUTH_RATE_LIMIT);
  if (!limit.allowed) return mobileJson({ error: "Too many attempts. Please try again shortly." }, 429);

  const user = await authenticate(email, parsed.data.password);
  if (!user || user.role !== "STUDENT") return mobileJson({ error: "Invalid email or password." }, 401);

  const credentials = await createMobileCredentials(user.id);
  if (!credentials) return mobileJson({ error: "Unable to sign in." }, 401);
  return mobileJson(credentials);
}
