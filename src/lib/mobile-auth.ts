import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { type User, type Session as DatabaseSession } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession, type Session, type SessionUser } from "@/lib/auth";

const ACCESS_LIFETIME_SECONDS = 15 * 60;
const REFRESH_LIFETIME_DAYS = 30;
const GOOGLE_TICKET_LIFETIME_SECONDS = 2 * 60;
const MOBILE_ISSUER = "saviours.pro";
const MOBILE_AUDIENCE = "saviours-android";
const LEGACY_CUTOFF = new Date("2026-01-29T00:00:00+05:30");

function mobileSecret(): Uint8Array {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error("JWT_SECRET is not configured");
  return createHash("sha256").update(`mobile-access-v1:${jwtSecret}`).digest();
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function googleTicketKey(ticket: string, challenge: string): string {
  return `glt_${createHash("sha256").update(ticket).digest("hex")}_${challenge}`;
}

function newRefreshToken(): string {
  return `mrt_${randomBytes(48).toString("base64url")}`;
}

function userSnapshot(user: User): SessionUser {
  const legacyPaid = user.createdAt < LEGACY_CUTOFF;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isPaid: user.isPaid || legacyPaid,
    planType: legacyPaid && user.planType === "FREE" ? "BUNDLE" : user.planType,
    subscriptionStatus: user.subscriptionStatus,
    subscriptionExpiry: user.subscriptionExpiry?.toISOString() ?? null,
    onboardingComplete: user.onboardingComplete,
    lnbChemistryUnlocked: user.lnbChemistryUnlocked,
  };
}

export function publicMobileUser(user: SessionUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isPaid: user.isPaid,
    planType: user.planType,
    subscriptionStatus: user.subscriptionStatus,
    subscriptionExpiry: user.subscriptionExpiry,
    onboardingComplete: user.onboardingComplete,
  };
}

async function signAccessToken(sessionId: string, userId: string): Promise<string> {
  return new SignJWT({ sid: sessionId, purpose: "mobile-access" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(MOBILE_ISSUER)
    .setAudience(MOBILE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_LIFETIME_SECONDS}s`)
    .sign(mobileSecret());
}

function refreshExpiry(): Date {
  const expiry = new Date();
  expiry.setUTCDate(expiry.getUTCDate() + REFRESH_LIFETIME_DAYS);
  return expiry;
}

export async function createMobileCredentials(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== "STUDENT") return null;

  const refreshToken = newRefreshToken();
  const record = await prisma.session.create({
    data: {
      userId: user.id,
      token: hashRefreshToken(refreshToken),
      expiresAt: refreshExpiry(),
    },
  });

  return {
    accessToken: await signAccessToken(record.id, user.id),
    refreshToken,
    expiresIn: ACCESS_LIFETIME_SECONDS,
    user: publicMobileUser(userSnapshot(user)),
  };
}

export async function rotateMobileCredentials(refreshToken: string) {
  if (!/^mrt_[A-Za-z0-9_-]{64}$/.test(refreshToken)) return null;
  const oldHash = hashRefreshToken(refreshToken);
  const existing = await prisma.session.findUnique({
    where: { token: oldHash },
    include: { user: true },
  });
  if (!existing || existing.expiresAt <= new Date() || existing.user.role !== "STUDENT") return null;

  const nextRefresh = newRefreshToken();
  const updated = await prisma.session.updateMany({
    where: { id: existing.id, token: oldHash, expiresAt: { gt: new Date() } },
    data: { token: hashRefreshToken(nextRefresh), expiresAt: refreshExpiry() },
  });
  if (updated.count !== 1) return null;

  return {
    accessToken: await signAccessToken(existing.id, existing.userId),
    refreshToken: nextRefresh,
    expiresIn: ACCESS_LIFETIME_SECONDS,
    user: publicMobileUser(userSnapshot(existing.user)),
  };
}

export async function revokeMobileCredentials(refreshToken: string): Promise<void> {
  if (!/^mrt_[A-Za-z0-9_-]{64}$/.test(refreshToken)) return;
  await prisma.session.deleteMany({ where: { token: hashRefreshToken(refreshToken) } });
}

/** A short-lived, single-use handoff for browser-based Google login. */
export async function createMobileGoogleTicket(userId: string, challenge: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || user.role !== "STUDENT") return null;

  const ticket = `glt_${randomBytes(32).toString("base64url")}`;
  await prisma.session.create({
    data: {
      userId,
      token: googleTicketKey(ticket, challenge),
      expiresAt: new Date(Date.now() + GOOGLE_TICKET_LIFETIME_SECONDS * 1000),
    },
  });
  return ticket;
}

export async function exchangeMobileGoogleTicket(ticket: string, codeVerifier: string) {
  if (!/^glt_[A-Za-z0-9_-]{43}$/.test(ticket)) return null;
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) return null;
  const challenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const token = googleTicketKey(ticket, challenge);
  const record = await prisma.session.findUnique({ where: { token } });
  if (!record || record.expiresAt <= new Date()) return null;

  const spent = await prisma.session.deleteMany({
    where: { id: record.id, token, expiresAt: { gt: new Date() } },
  });
  if (spent.count !== 1) return null;
  return createMobileCredentials(record.userId);
}

function activeStudentSession(record: DatabaseSession & { user: User }): Session | null {
  if (record.expiresAt <= new Date() || record.user.role !== "STUDENT") return null;
  return { user: userSnapshot(record.user), expires: record.expiresAt.toISOString() };
}

export async function getMobileSessionFromBearer(authorization: string | null): Promise<Session | null> {
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(authorization ?? "");
  if (!match) return null;

  try {
    const { payload } = await jwtVerify(match[1], mobileSecret(), {
      issuer: MOBILE_ISSUER,
      audience: MOBILE_AUDIENCE,
    });
    if (payload.purpose !== "mobile-access" || typeof payload.sid !== "string" || typeof payload.sub !== "string") return null;
    const record = await prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });
    if (!record || record.userId !== payload.sub) return null;
    return activeStudentSession(record);
  } catch {
    return null;
  }
}

/** Shared cookie-or-bearer session resolver for REST routes serving both clients. */
export async function getRequestSession(request: { headers: Headers }): Promise<Session | null> {
  const authorization = request.headers.get("authorization");
  return authorization ? getMobileSessionFromBearer(authorization) : getSession();
}
