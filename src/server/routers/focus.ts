
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createTRPCRouter, featurePreviewProcedure } from "@/server/trpc";
import { FEATURE_PREVIEW_LIMIT_MESSAGE } from "@/lib/feature-preview";
import { hasPaidAccess } from "@/lib/paid-access";
import { FocusTaskType, FocusModeType, FocusQuality, FocusCompletionStatus } from "@prisma/client";

const protectedProcedure = featurePreviewProcedure("focus-mode");

const focusModeInput = z.union([
    z.nativeEnum(FocusModeType),
    z.enum(["DEEP", "DEEP_45", "DEEP_60", "LIGHT", "CUSTOM"]),
]);

function normalizeFocusMode(mode: z.infer<typeof focusModeInput>): FocusModeType {
    if (mode === "POMODORO") return FocusModeType.POMODORO;
    if (mode === "LIGHT" || mode === "LIGHT_FOCUS") return FocusModeType.LIGHT_FOCUS;
    return FocusModeType.DEEP_FOCUS;
}

export const focusRouter = createTRPCRouter({
    /**
     * Log a completed focus session
     */
    logSession: protectedProcedure
        .input(
            z.object({
                subject: z.string(),
                taskType: z.nativeEnum(FocusTaskType),
                mode: focusModeInput,
                plannedDuration: z.number(),
                actualDuration: z.number(),
                completionStatus: z.nativeEnum(FocusCompletionStatus),
                quality: z.nativeEnum(FocusQuality),
                difficulty: z.string().optional(),
                notes: z.string().optional(),
                // NEW: Dynamic timer fields
                totalPlannedMinutes: z.number().optional(),
                focusStyle: z.string().optional(),
                customFocusMins: z.number().optional(),
                customBreakMins: z.number().optional(),
                blocksPlanned: z.number().optional(),
                blocksCompleted: z.number().optional(),
            })
        )
        .mutation(async ({ ctx, input }) => {
            if (!ctx.user.isDemo && normalizeFocusMode(input.mode) !== FocusModeType.POMODORO) {
                const user = await ctx.prisma.user.findUnique({
                    where: { id: ctx.user.id },
                    select: { isPaid: true, planType: true, subscriptionStatus: true, subscriptionExpiry: true, createdAt: true },
                });
                if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
                if (!hasPaidAccess(user)) {
                    throw new TRPCError({
                        code: "FORBIDDEN",
                        message: `${FEATURE_PREVIEW_LIMIT_MESSAGE}: Upgrade to Pro or get the Sidekick bundle to use Deep Focus.`,
                    });
                }
            }
            const session = await ctx.prisma.focusSession.create({
                data: {
                    userId: ctx.user.id,
                    subject: input.subject,
                    taskType: input.taskType,
                    mode: normalizeFocusMode(input.mode),
                    plannedDuration: input.plannedDuration,
                    actualDuration: input.actualDuration,
                    completionStatus: input.completionStatus,
                    quality: input.quality,
                    difficulty: input.difficulty,
                    notes: input.notes,
                    // NEW fields
                    totalPlannedMinutes: input.totalPlannedMinutes,
                    focusStyle: input.focusStyle,
                    customFocusMins: input.customFocusMins,
                    customBreakMins: input.customBreakMins,
                    blocksPlanned: input.blocksPlanned,
                    blocksCompleted: input.blocksCompleted || 0,
                },
            });
            return session;
        }),

    /**
     * Get recent sessions for the user
     */
    getRecentSessions: protectedProcedure
        .input(z.object({ limit: z.number().min(1).max(20).default(5) }))
        .query(async ({ ctx, input }) => {
            const sessions = await ctx.prisma.focusSession.findMany({
                where: { userId: ctx.user.id },
                orderBy: { createdAt: "desc" },
                take: input.limit,
            });
            return sessions;
        }),
});
