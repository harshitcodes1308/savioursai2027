import { NextResponse } from "next/server";
import { numericalMasteryData } from "@/data/numerical-mastery-data";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { getMobileExploreAccess, MOBILE_PRIVATE_HEADERS } from "@/lib/mobile-explore-access";

export async function GET(request: Request) {
  if (!FEATURE_FLAGS.numericalMastery) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const chapterId = params.get("chapter");
  const topicId = params.get("topic");
  if (!chapterId) return NextResponse.json({
    chapters: numericalMasteryData.map((chapter, chapterIndex) => ({
      id: chapter.id, name: chapter.name, topics: chapter.topics.map((topic, topicIndex) => ({ id: topic.id, name: topic.name, locked: !access.paid && (chapterIndex !== 0 || topicIndex !== 0) })),
      locked: !access.paid && chapterIndex !== 0,
    })),
    fullAccess: access.paid,
  }, { headers: MOBILE_PRIVATE_HEADERS });

  const chapterIndex = numericalMasteryData.findIndex((item) => item.id === chapterId);
  const chapter = numericalMasteryData[chapterIndex];
  const topicIndex = chapter?.topics.findIndex((item) => item.id === topicId) ?? -1;
  if (!chapter || topicIndex < 0) return NextResponse.json({ error: "Unknown topic" }, { status: 404 });
  if (!access.paid && (chapterIndex !== 0 || topicIndex !== 0)) return NextResponse.json({ error: "FREE_PREVIEW_LIMIT_REACHED" }, { status: 403 });
  return NextResponse.json({ chapter: { id: chapter.id, name: chapter.name }, topic: chapter.topics[topicIndex], fullAccess: access.paid }, { headers: MOBILE_PRIVATE_HEADERS });
}
