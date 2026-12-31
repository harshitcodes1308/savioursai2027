import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getRequestSession } from '@/lib/mobile-auth';
import { MONTHLY_MISSION, getCurrentMonthIndex } from '@/data/monthly-mission';
import { READY_SUBJECTS, READY_TIME_LIMIT_SECONDS, buildReadinessTest, getVerdict } from '@/data/preboard-ready';

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization, Cookie' };

export async function GET(request: NextRequest) {
  const session = (await getRequestSession(request))?.user;
  if (!session || session.role !== 'STUDENT') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const kind = request.nextUrl.searchParams.get('kind');
  if (kind === 'mission') return NextResponse.json({ months: MONTHLY_MISSION, currentMonth: getCurrentMonthIndex() }, { headers });
  if (kind === 'ready-subjects') return NextResponse.json({ subjects: READY_SUBJECTS.map(({ id, name }) => ({ id, name })) }, { headers });
  if (kind === 'ready-test') {
    const subject = READY_SUBJECTS.find(item => item.id === request.nextUrl.searchParams.get('subject'));
    if (!subject) return NextResponse.json({ error: 'Unknown subject' }, { status: 404 });
    const questions = buildReadinessTest(subject).map(({ id, question, chapter, options, isBlindSpot }) => ({ id, question, chapter, options, isBlindSpot }));
    return NextResponse.json({ subject: { id: subject.id, name: subject.name }, questions, timeLimitSeconds: READY_TIME_LIMIT_SECONDS }, { headers });
  }
  return NextResponse.json({ error: 'Unknown roadmap request' }, { status: 400 });
}

const submission = z.object({
  subject: z.string().min(1),
  questionIds: z.array(z.string()).min(1).max(15),
  answers: z.record(z.string(), z.number().int().min(0).max(3)),
});

export async function POST(request: NextRequest) {
  const session = (await getRequestSession(request))?.user;
  if (!session || session.role !== 'STUDENT') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = submission.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid answers' }, { status: 400 });
  const subject = READY_SUBJECTS.find(item => item.id === parsed.data.subject);
  if (!subject) return NextResponse.json({ error: 'Unknown subject' }, { status: 404 });
  const lookup = new Map(subject.questions.map(question => [question.id, question]));
  if (new Set(parsed.data.questionIds).size !== parsed.data.questionIds.length) return NextResponse.json({ error: 'Duplicate questions' }, { status: 400 });
  const questions = parsed.data.questionIds.map(id => lookup.get(id));
  if (questions.some(question => !question)) return NextResponse.json({ error: 'Unknown question' }, { status: 400 });
  const blind = new Set(subject.blindSpots);
  const rows = questions.map(question => {
    const item = question!;
    const selected = parsed.data.answers[item.id];
    const correct = selected === item.correctAnswer;
    return { id: item.id, chapter: item.chapter, selected: selected ?? null, correct, correctAnswer: item.correctAnswer, isBlindSpot: blind.has(item.chapter) };
  });
  const score = rows.filter(row => row.correct).length;
  const blindSpotMisses = rows.filter(row => !row.correct && row.isBlindSpot).length;
  const weakChapters = [...new Set(rows.filter(row => !row.correct).map(row => row.chapter))];
  return NextResponse.json({ score, total: rows.length, blindSpotMisses, weakChapters, verdict: getVerdict(score, rows.length, blindSpotMisses), rows }, { headers });
}
