import { TRPCError } from "@trpc/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { createTRPCRouter, featurePreviewProcedure } from "@/server/trpc";
import { evaluateTest, generateMCQs, getCustomTestCatalog } from "@/lib/test-generator";
import type { MCQ } from "@/lib/custom-test-types";

const access = featurePreviewProcedure("custom-tests");
const startAccess = featurePreviewProcedure("custom-tests", { consume: true });
const attemptInput = z.object({ attemptId: z.string().min(1) });
const answerValues = z.record(z.string(), z.number().int().min(0).max(3));

function asQuestions(value: unknown): MCQ[] {
    if (!Array.isArray(value) || !value.every((item) =>
        item && typeof item === "object" && typeof item.id === "string" &&
        typeof item.question === "string" && Array.isArray(item.options) &&
        typeof item.correctAnswer === "number"
    )) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This is not a custom test attempt." });
    }
    return value as MCQ[];
}

function withoutSolutions(questions: MCQ[]) {
    return questions.map(({ id, question, options, chapter, difficulty }) => ({
        id, question, options, chapter, difficulty,
    }));
}

function validateAnswers(questions: MCQ[], answers: Record<string, number>) {
    for (const [id, answer] of Object.entries(answers)) {
        const question = questions.find((item) => item.id === id);
        if (!question || answer >= question.options.length) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid question answer." });
        }
    }
}

export const mobilePracticeRouter = createTRPCRouter({
    catalog: access.query(() => getCustomTestCatalog()),

    start: startAccess
        .input(z.object({
            subject: z.string().min(1),
            chapters: z.array(z.string().min(1)).min(1).max(30),
            totalQuestions: z.number().int().min(1).max(20),
            duration: z.number().int().min(1).max(180),
        }))
        .mutation(async ({ ctx, input }) => {
            const catalog = getCustomTestCatalog().find((item) => item.id === input.subject);
            if (!catalog || input.chapters.some((chapter) => !catalog.chapters.some((item) => item.id === chapter))) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid subject or chapter." });
            }
            const questions = await generateMCQs({
                subject: input.subject,
                chapters: input.chapters,
                count: input.totalQuestions,
            });
            const attempt = await ctx.prisma.testAttempt.create({
                data: {
                    studentId: ctx.user.id,
                    subject: input.subject,
                    chapters: input.chapters,
                    totalQuestions: questions.length,
                    duration: input.duration,
                    questions: questions as unknown as Prisma.InputJsonValue,
                    answers: {},
                    status: "IN_PROGRESS",
                },
            });
            return { attemptId: attempt.id, questions: withoutSolutions(questions), duration: attempt.duration };
        }),

    attempt: access.input(attemptInput).query(async ({ ctx, input }) => {
        const attempt = await ctx.prisma.testAttempt.findFirst({
            where: { id: input.attemptId, studentId: ctx.user.id },
            include: { result: true },
        });
        if (!attempt) throw new TRPCError({ code: "NOT_FOUND" });
        const questions = asQuestions(attempt.questions);
        return {
            attemptId: attempt.id,
            subject: attempt.subject,
            duration: attempt.duration,
            startedAt: attempt.startedAt,
            status: attempt.status,
            answers: attempt.answers as Record<string, number> | null,
            questions: attempt.status === "SUBMITTED" ? questions : withoutSolutions(questions),
            result: attempt.result,
        };
    }),

    answer: access.input(attemptInput.extend({
        questionId: z.string().min(1),
        answer: z.number().int().min(0).max(3),
    })).mutation(async ({ ctx, input }) => {
        const attempt = await ctx.prisma.testAttempt.findFirst({
            where: { id: input.attemptId, studentId: ctx.user.id },
        });
        if (!attempt) throw new TRPCError({ code: "NOT_FOUND" });
        if (attempt.status !== "IN_PROGRESS") throw new TRPCError({ code: "BAD_REQUEST", message: "Test already submitted." });
        const questions = asQuestions(attempt.questions);
        validateAnswers(questions, { [input.questionId]: input.answer });
        const answers = { ...(attempt.answers as Record<string, number> | null || {}), [input.questionId]: input.answer };
        const updated = await ctx.prisma.testAttempt.updateMany({
            where: { id: attempt.id, studentId: ctx.user.id, status: "IN_PROGRESS" },
            data: { answers },
        });
        if (updated.count === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Test already submitted." });
        return { saved: true };
    }),

    submit: access.input(attemptInput.extend({ answers: answerValues.optional() }))
        .mutation(async ({ ctx, input }) => {
            const attempt = await ctx.prisma.testAttempt.findFirst({
                where: { id: input.attemptId, studentId: ctx.user.id },
                include: { result: true },
            });
            if (!attempt) throw new TRPCError({ code: "NOT_FOUND" });
            const questions = asQuestions(attempt.questions);
            if (attempt.status === "SUBMITTED" && attempt.result) {
                return { result: attempt.result, questions };
            }
            if (attempt.status !== "IN_PROGRESS") throw new TRPCError({ code: "BAD_REQUEST" });

            const answers = { ...(attempt.answers as Record<string, number> | null || {}), ...(input.answers || {}) };
            validateAnswers(questions, answers);
            const evaluation = evaluateTest(questions, answers);
            const timeTaken = Math.floor((Date.now() - attempt.startedAt.getTime()) / 60000);
            const percentTimeUsed = (timeTaken / attempt.duration) * 100;
            const timeManagement = percentTimeUsed < 70 ? "Excellent" : percentTimeUsed > 95 ? "Needs Improvement" : "Good";

            const result = await ctx.prisma.$transaction(async (tx) => {
                const claimed = await tx.testAttempt.updateMany({
                    where: { id: attempt.id, studentId: ctx.user.id, status: "IN_PROGRESS" },
                    data: { status: "SUBMITTED", submittedAt: new Date(), answers },
                });
                if (claimed.count === 0) return tx.testResult.findUnique({ where: { attemptId: attempt.id } });
                return tx.testResult.create({
                    data: {
                        attemptId: attempt.id,
                        totalQuestions: attempt.totalQuestions,
                        attempted: evaluation.attempted,
                        correct: evaluation.correct,
                        incorrect: evaluation.incorrect,
                        unattempted: evaluation.unattempted,
                        accuracy: evaluation.accuracy,
                        timeTaken,
                        strongChapters: evaluation.strongChapters,
                        weakChapters: evaluation.weakChapters,
                        mistakePatterns: [],
                        timeManagement,
                    },
                });
            });
            if (!result) throw new TRPCError({ code: "CONFLICT", message: "Test is still being submitted. Try again." });
            return { result, questions };
        }),

    history: access.query(async ({ ctx }) => {
        const attempts = await ctx.prisma.testAttempt.findMany({
            where: { studentId: ctx.user.id, status: "SUBMITTED", result: { isNot: null } },
            include: { result: true },
            orderBy: { submittedAt: "desc" },
            take: 20,
        });
        return attempts.filter((attempt) => {
            try { asQuestions(attempt.questions); return true; } catch { return false; }
        }).map((attempt) => ({
            attemptId: attempt.id,
            subject: attempt.subject,
            submittedAt: attempt.submittedAt,
            totalQuestions: attempt.totalQuestions,
            result: attempt.result,
        }));
    }),
});
