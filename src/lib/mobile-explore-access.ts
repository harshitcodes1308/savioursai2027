import { getRequestSession } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { hasPaidAccess } from "@/lib/paid-access";

export async function getMobileExploreAccess(request: Request): Promise<{ userId: string; paid: boolean } | null> {
  const session = (await getRequestSession(request))?.user;
  if (!session || session.role !== "STUDENT") return null;
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { createdAt: true, isPaid: true, planType: true, subscriptionStatus: true, subscriptionExpiry: true },
  });
  if (!user) return null;
  return { userId: session.id, paid: hasPaidAccess(user) };
}

export const MOBILE_PRIVATE_HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" };
