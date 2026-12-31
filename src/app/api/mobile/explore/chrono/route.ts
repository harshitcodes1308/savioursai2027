import { NextResponse } from "next/server";
import { CHRONO_DATA } from "@/data/chrono-config";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { getMobileExploreAccess, MOBILE_PRIVATE_HEADERS } from "@/lib/mobile-explore-access";

const FREE_DATES = 10;

export async function GET(request: Request) {
  if (!FEATURE_FLAGS.chronoScroll) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rawIndex = new URL(request.url).searchParams.get("index");
  const index = rawIndex === null ? 0 : Number(rawIndex);
  if (!Number.isInteger(index) || index < 0 || index >= CHRONO_DATA.length) {
    return NextResponse.json({ error: "Unknown event" }, { status: 404 });
  }
  if (!access.paid && index >= FREE_DATES) {
    return NextResponse.json({ error: "FREE_PREVIEW_LIMIT_REACHED" }, { status: 403 });
  }
  const event = CHRONO_DATA[index];
  return NextResponse.json({
    index,
    total: CHRONO_DATA.length,
    freeDates: FREE_DATES,
    fullAccess: access.paid,
    event: {
      id: event.id,
      year: event.year,
      title: event.title,
      bullets: event.bullets,
      importance: event.importance,
      recall: { question: event.recall_question.question, options: event.recall_question.options },
    },
  }, { headers: MOBILE_PRIVATE_HEADERS });
}

export async function POST(request: Request) {
  if (!FEATURE_FLAGS.chronoScroll) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const index = body?.index;
  const selected = body?.selected;
  if (!Number.isInteger(index) || index < 0 || index >= CHRONO_DATA.length || !Number.isInteger(selected) || selected < 0 || selected > 3) {
    return NextResponse.json({ error: "Invalid answer" }, { status: 400 });
  }
  if (!access.paid && index >= FREE_DATES) {
    return NextResponse.json({ error: "FREE_PREVIEW_LIMIT_REACHED" }, { status: 403 });
  }
  const correctIndex = CHRONO_DATA[index].recall_question.correct_index;
  return NextResponse.json({ correct: selected === correctIndex, correctIndex }, { headers: MOBILE_PRIVATE_HEADERS });
}
