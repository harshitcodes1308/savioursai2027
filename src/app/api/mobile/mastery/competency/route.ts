import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { PrecisionQuestion } from "@/data/precision-config";
import { TIME_PER_MARK, calculateAnalytics } from "@/data/precision-config";
import { physicsQuestions } from "@/data/precision-physics";
import { mathsQuestions } from "@/data/precision-maths";
import { chemistryQuestions } from "@/data/precision-chemistry";
import { PRECISION_BIOLOGY } from "@/data/precision-biology";
import { computerQuestions } from "@/data/precision-computers";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { getMobileExploreAccess, MOBILE_PRIVATE_HEADERS } from "@/lib/mobile-explore-access";
import { prisma } from "@/lib/prisma";

const banks: Record<string, PrecisionQuestion[]> = {
  Physics: physicsQuestions, Mathematics: mathsQuestions, Chemistry: chemistryQuestions,
  Biology: PRECISION_BIOLOGY, "Computer Applications": computerQuestions,
};
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), subject: z.string(), chapter: z.string() }),
  z.object({ action: z.literal("submit"), attemptId: z.string(), answers: z.record(z.string(), z.number().int().min(0).max(3)), times: z.record(z.string(), z.number().int().min(0).max(1200)).optional() }),
]);

function catalog(paid: boolean) {
  return Object.entries(banks).map(([id, questions]) => {
    const chapters = [...new Set(questions.map((question) => question.chapter))];
    return { id, chapters: chapters.map((name, index) => ({ id: name, name, count: questions.filter((question) => question.chapter === name).length, locked: !paid && index > 0 })) };
  });
}

function safeQuestions(questions: PrecisionQuestion[]) {
  return questions.map(({ id, chapter, year, marks, question, options }) => ({ id, chapter, year, marks, question, options }));
}

export async function GET(request: Request) {
  if (!FEATURE_FLAGS.competencyTest) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const attemptId = new URL(request.url).searchParams.get("attemptId");
  if (!attemptId) return NextResponse.json({ subjects: catalog(access.paid) }, { headers: MOBILE_PRIVATE_HEADERS });
  const attempt = await prisma.testAttempt.findFirst({ where: { id: attemptId, studentId: access.userId }, include: { result: true } });
  if (!attempt || !Array.isArray(attempt.questions)) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  const questions = attempt.questions as unknown as PrecisionQuestion[];
  if (!questions.every((question) => typeof question.marks === "number" && Array.isArray(question.options))) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  return NextResponse.json({ attemptId, status: attempt.status, questions: attempt.status === "SUBMITTED" ? questions : safeQuestions(questions), result: attempt.result }, { headers: MOBILE_PRIVATE_HEADERS });
}

export async function POST(request: Request) {
  if (!FEATURE_FLAGS.competencyTest) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (parsed.data.action === "start") {
    const { subject, chapter } = parsed.data;
    const subjectCatalog = catalog(access.paid).find((item) => item.id === subject);
    const selected = subjectCatalog?.chapters.find((item) => item.id === chapter);
    if (!selected) return NextResponse.json({ error: "Unknown chapter" }, { status: 404 });
    if (selected.locked) return NextResponse.json({ error: "FREE_PREVIEW_LIMIT_REACHED" }, { status: 403 });
    const questions = banks[subject].filter((item) => item.chapter === chapter);
    if (!questions.length) return NextResponse.json({ error: "No questions available" }, { status: 404 });
    const duration = Math.ceil(questions.reduce((sum, question) => sum + (TIME_PER_MARK[question.marks] || 60), 0) / 60);
    const attempt = await prisma.testAttempt.create({ data: {
      studentId: access.userId, subject, chapters: [chapter], totalQuestions: questions.length,
      duration, questions: questions as unknown as Prisma.InputJsonValue, answers: {}, status: "IN_PROGRESS",
    } });
    return NextResponse.json({ attemptId: attempt.id, duration, questions: safeQuestions(questions) }, { headers: MOBILE_PRIVATE_HEADERS });
  }
  const submission = parsed.data as Extract<z.infer<typeof input>, { action: "submit" }>;
  const attempt = await prisma.testAttempt.findFirst({ where: { id: submission.attemptId, studentId: access.userId }, include: { result: true } });
  if (!attempt || !Array.isArray(attempt.questions)) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  const questions = attempt.questions as unknown as PrecisionQuestion[];
  if (!questions.every((question) => typeof question.marks === "number" && Array.isArray(question.options))) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  if (attempt.status === "SUBMITTED" && attempt.result) return NextResponse.json({ result: attempt.result, questions }, { headers: MOBILE_PRIVATE_HEADERS });
  if (attempt.status !== "IN_PROGRESS") return NextResponse.json({ error: "Attempt unavailable" }, { status: 409 });
  const answers = submission.answers;
  for (const [id, answer] of Object.entries(answers)) {
    const question = questions.find((item) => item.id === id);
    if (!question || answer >= question.options.length) return NextResponse.json({ error: "Invalid answer" }, { status: 400 });
  }
  const analytics = calculateAnalytics(questions.map((question) => {
    const allottedTime = TIME_PER_MARK[question.marks] || 60;
    const selectedAnswer = answers[question.id] ?? null;
    const actualTimeTaken = submission.times?.[question.id] ?? allottedTime;
    return { questionId: question.id, chapter: question.chapter, year: question.year, marks: question.marks,
      allottedTime, actualTimeTaken, timeDeviation: actualTimeTaken - allottedTime,
      isCorrect: selectedAnswer === question.correctAnswer, marksEarned: selectedAnswer === question.correctAnswer ? question.marks : 0, selectedAnswer };
  }), attempt.subject, (attempt.chapters as string[])[0] || "");
  const attempted = Object.keys(answers).length;
  const correct = questions.filter((question) => answers[question.id] === question.correctAnswer).length;
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.testAttempt.updateMany({ where: { id: attempt.id, studentId: access.userId, status: "IN_PROGRESS" }, data: { status: "SUBMITTED", submittedAt: new Date(), answers } });
    if (!claimed.count) return tx.testResult.findUnique({ where: { attemptId: attempt.id } });
    return tx.testResult.create({ data: {
      attemptId: attempt.id, totalQuestions: questions.length, attempted,
      correct, incorrect: attempted - correct,
      unattempted: questions.length - attempted, accuracy: attempted ? (correct / attempted) * 100 : 0,
      timeTaken: Math.ceil(analytics.totalTimeTaken / 60), strongChapters: analytics.accuracy >= 75 ? [(attempt.chapters as string[])[0]] : [],
      weakChapters: analytics.accuracy < 50 ? [(attempt.chapters as string[])[0]] : [], mistakePatterns: [], timeManagement: analytics.timeEfficiencyScore >= 90 ? "Excellent" : analytics.timeEfficiencyScore >= 70 ? "Good" : "Needs Improvement",
    } });
  });
  if (!result) return NextResponse.json({ error: "Please retry" }, { status: 409 });
  return NextResponse.json({ result, analytics, questions }, { headers: MOBILE_PRIVATE_HEADERS });
}
