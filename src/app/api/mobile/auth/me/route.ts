import { NextRequest } from "next/server";
import { getMobileSessionFromBearer, publicMobileUser } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";

export async function GET(request: NextRequest) {
  const session = await getMobileSessionFromBearer(request.headers.get("authorization"));
  if (!session) return mobileJson({ error: "Unauthorized." }, 401);
  return mobileJson({ user: publicMobileUser(session.user) });
}
