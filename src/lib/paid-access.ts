const CUTOFF_DATE = new Date("2026-01-29T00:00:00+05:30");

/** DB-backed entitlement check shared by web and mobile feature gates. */
export function hasPaidAccess(user: {
    isPaid: boolean;
    planType: string;
    subscriptionStatus: string;
    subscriptionExpiry: Date | null;
    createdAt: Date;
}) {
    const isGrandfathered = user.createdAt < CUTOFF_DATE;
    const hasActiveSub =
        (user.planType === "PRO" || user.planType === "BUNDLE") &&
        user.subscriptionStatus === "ACTIVE";
    const isExpired = user.subscriptionExpiry !== null && user.subscriptionExpiry < new Date();
    return isGrandfathered || user.isPaid || (hasActiveSub && !isExpired);
}
