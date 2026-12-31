import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createToken, setSessionCookie } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth";
import { getReferrerId } from "@/lib/referrals";
import { createMobileGoogleTicket } from "@/lib/mobile-auth";

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const error = searchParams.get("error");
    const state = searchParams.get("state");
    const mobileState = request.cookies.get("oauth-mobile-state")?.value;
    const mobileChallenge = request.cookies.get("oauth-mobile-challenge")?.value;
    const mobileFlow = Boolean(state && mobileState === state && mobileChallenge);

    function mobileRedirect(result: { ticket?: string; error?: string }) {
        const url = new URL("savioursai://auth/google");
        if (result.ticket) url.searchParams.set("ticket", result.ticket);
        if (result.error) url.searchParams.set("error", result.error);
        const headers = new Headers({ Location: url.toString(), "Cache-Control": "no-store" });
        for (const name of ["oauth-mobile-state", "oauth-mobile-challenge", "oauth-mobile-referral"]) {
            headers.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
        }
        return new NextResponse(null, { status: 302, headers });
    }
    // Must match the baseUrl used in /api/auth/google so the token-exchange
    // redirect_uri and post-auth redirects stay on the same host.
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const forwardedHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const baseUrl = forwardedHost
        ? `${forwardedProto || (forwardedHost.startsWith("localhost") ? "http" : "https")}://${forwardedHost}`
        : process.env.NEXTAUTH_URL || "http://localhost:3000";

    if (error || !code) {
        if (mobileFlow) return mobileRedirect({ error: "google_auth_failed" });
        return NextResponse.redirect(`${baseUrl}/login?error=google_auth_failed`);
    }

    // Verify CSRF state token against the cookie we set on the outbound leg.
    const storedState = request.cookies.get("oauth-state")?.value;
    if (!state || (!mobileFlow && (!storedState || state !== storedState))) {
        if (mobileState && state === mobileState) return mobileRedirect({ error: "csrf_validation_failed" });
        return NextResponse.redirect(`${baseUrl}/login?error=csrf_validation_failed`);
    }

    try {
        // Exchange code for tokens
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                code,
                client_id: process.env.GOOGLE_CLIENT_ID,
                client_secret: process.env.GOOGLE_CLIENT_SECRET,
                redirect_uri: `${baseUrl}/api/auth/google/callback`,
                grant_type: "authorization_code",
            }),
        });

        const tokenData = await tokenRes.json();

        if (!tokenData.access_token) {
            console.error("Google token exchange failed:", tokenData);
            if (mobileFlow) return mobileRedirect({ error: "google_token_failed" });
            return NextResponse.redirect(`${baseUrl}/login?error=google_token_failed`);
        }

        // Get user profile from Google
        const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });

        const profile = await profileRes.json();

        if (!profileRes.ok || !profile.email || profile.verified_email !== true) {
            if (mobileFlow) return mobileRedirect({ error: "google_no_email" });
            return NextResponse.redirect(`${baseUrl}/login?error=google_no_email`);
        }

        // Find or create user in DB
        let user = await prisma.user.findUnique({
            where: { email: profile.email.toLowerCase() },
        });

        // GRANDFATHERING LOGIC
        const CUTOFF_DATE = new Date("2026-01-29T00:00:00+05:30");

        if (!user) {
            // New user — create account
            const referredById = await getReferrerId(request.cookies.get(mobileFlow ? "oauth-mobile-referral" : "oauth-referral")?.value);
            user = await prisma.user.create({
                data: {
                    email: profile.email.toLowerCase(),
                    name: profile.name || profile.email.split("@")[0],
                    password: null, // Google users don't have passwords
                    image: profile.picture || null,
                    authProvider: "google",
                    role: "STUDENT",
                    isPaid: false,
                    emailVerified: new Date(),
                    referredById,
                },
            });

            // Create default student profile
            await prisma.studentProfile.create({
                data: { userId: user.id, grade: 10 },
            });
        } else {
            // Existing user — update their Google info if they didn't have it
            if (user.authProvider !== "google") {
                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        authProvider: "google",
                        image: user.image || profile.picture || null,
                        emailVerified: user.emailVerified || new Date(),
                    },
                });
            }
        }

        if (mobileFlow) {
            const ticket = await createMobileGoogleTicket(user.id, mobileChallenge!);
            if (!ticket) return mobileRedirect({ error: "google_account_unavailable" });
            return mobileRedirect({ ticket });
        }

        // Determine isPaid status (with legacy grandfathering)
        const isLegacyUser = user.createdAt < CUTOFF_DATE;
        const isPaid = user.isPaid || isLegacyUser;

        // Create session
        const sessionUser: SessionUser = {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            isPaid,
            planType: isLegacyUser && user.planType === "FREE" ? "BUNDLE" : user.planType,
            subscriptionStatus: user.subscriptionStatus,
            subscriptionExpiry: user.subscriptionExpiry?.toISOString() ?? null,
            onboardingComplete: user.onboardingComplete,
            lnbChemistryUnlocked: user.lnbChemistryUnlocked,
        };

        const token = await createToken(sessionUser);
        await setSessionCookie(token, true); // Remember me = true for Google users

        // Redirect: if onboarding not complete, go there; otherwise dashboard
        const redirectUrl = !user.onboardingComplete
            ? `${baseUrl}/onboarding`
            : `${baseUrl}/dashboard`;

        // Clear the oauth-state cookie by emitting an expired Set-Cookie.
        const headers = new Headers({ Location: redirectUrl, "Cache-Control": "no-store" });
        headers.append("Set-Cookie", "oauth-state=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
        headers.append("Set-Cookie", "oauth-referral=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
        return new NextResponse(null, {
            status: 302,
            headers,
        });
    } catch (err) {
        console.error("Google auth callback error:", err);
        if (mobileFlow) return mobileRedirect({ error: "google_auth_error" });
        return NextResponse.redirect(`${baseUrl}/login?error=google_auth_error`);
    }
}
