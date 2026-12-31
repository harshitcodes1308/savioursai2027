import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { revokeMobileCredentials } from "@/lib/mobile-auth";

const schema = z.object({ refreshToken: z.string().max(128) });

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (parsed.success) await revokeMobileCredentials(parsed.data.refreshToken);
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
