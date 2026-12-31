import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getMobileSessionFromBearer, publicMobileUser } from "@/lib/mobile-auth";
import { mobileJson } from "@/lib/mobile-auth-http";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().regex(/^\d{10}$/),
});

export async function POST(request: NextRequest) {
  const session = await getMobileSessionFromBearer(request.headers.get("authorization"));
  if (!session) return mobileJson({ error: "Unauthorized." }, 401);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return mobileJson({ error: "Enter your name and a 10-digit phone number." }, 400);

  try {
    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: { name: parsed.data.name, phone: parsed.data.phone, onboardingComplete: true },
    });
    return mobileJson({ user: publicMobileUser({ ...session.user, name: user.name, onboardingComplete: true }) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return mobileJson({ error: "This phone is already registered to another account." }, 409);
    }
    console.error("[mobile-onboarding]", error);
    return mobileJson({ error: "Unable to save your profile right now." }, 500);
  }
}
