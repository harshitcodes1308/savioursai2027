import { NextRequest } from "next/server";
import { z } from "zod";
import { rotateMobileCredentials } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";

const schema = z.object({ refreshToken: z.string().max(128) });

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return mobileJson({ error: "Invalid session." }, 401);
  const credentials = await rotateMobileCredentials(parsed.data.refreshToken);
  if (!credentials) return mobileJson({ error: "Session expired. Please sign in again." }, 401);
  return mobileJson(credentials);
}
