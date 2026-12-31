import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { createUser } from "@/lib/auth";
import { checkRateLimitAsync, AUTH_RATE_LIMIT } from "@/lib/api-rate-limit";
import { createMobileCredentials } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  email: z.email().max(320),
  password: z.string().min(6).max(200),
  name: z.string().trim().min(2).max(100),
  phone: z.string().regex(/^\d{10}$/).optional(),
  referralCode: z.string().trim().max(20).optional(),
});

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return mobileJson({ error: "Check your name, email, password, and phone." }, 400);

  const email = parsed.data.email.trim().toLowerCase();
  const limit = await checkRateLimitAsync(`mobile-signup:${email}`, AUTH_RATE_LIMIT);
  if (!limit.allowed) return mobileJson({ error: "Too many attempts. Please try again shortly." }, 429);

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return mobileJson({ error: "This email is already registered. Sign in instead." }, 409);

  try {
    const user = await createUser(email, parsed.data.password, parsed.data.name, "STUDENT", parsed.data.phone, parsed.data.referralCode);
    await prisma.studentProfile.create({ data: { userId: user.id, grade: 10 } });
    const credentials = await createMobileCredentials(user.id);
    if (!credentials) return mobileJson({ error: "Unable to finish registration." }, 500);
    return mobileJson(credentials, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return mobileJson({ error: "This email or phone is already registered." }, 409);
    }
    console.error("[mobile-signup]", error);
    return mobileJson({ error: "Unable to create your account right now." }, 500);
  }
}
