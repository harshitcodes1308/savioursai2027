import { NextResponse } from "next/server";
import { getAnswerKey } from "@/data/tyq-papers";
import { TYQ_SUBJECTS } from "@/data/tyq-config";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { getMobileExploreAccess, MOBILE_PRIVATE_HEADERS } from "@/lib/mobile-explore-access";

export async function GET(request: Request) {
  if (!FEATURE_FLAGS.guessPapers) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const subjectId = params.get("subject");
  if (!access.paid && subjectId !== "physics") {
    return NextResponse.json({ error: "FREE_PREVIEW_LIMIT_REACHED" }, { status: 403 });
  }
  const number = Number(params.get("paper"));
  const subject = TYQ_SUBJECTS.find((item) => item.id === subjectId);
  if (!subject || !Number.isInteger(number) || number < 1 || number > subject.papers) {
    return NextResponse.json({ error: "Unknown paper" }, { status: 404 });
  }
  const key = getAnswerKey(subjectId!, number);
  if (!key) return NextResponse.json({ error: "Unknown answer key" }, { status: 404 });
  return NextResponse.json({ answerKey: key }, { headers: MOBILE_PRIVATE_HEADERS });
}
