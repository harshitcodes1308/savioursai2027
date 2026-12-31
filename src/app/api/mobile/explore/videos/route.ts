import { NextResponse } from "next/server";
import { ALL_SUBJECT_MARATHON, VIDEO_LECTURES } from "@/data/video-lectures";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { getMobileExploreAccess, MOBILE_PRIVATE_HEADERS } from "@/lib/mobile-explore-access";

export async function GET(request: Request) {
  if (!FEATURE_FLAGS.videoLectures) return NextResponse.json({ error: "Feature unavailable" }, { status: 404 });
  const access = await getMobileExploreAccess(request);
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ subjects: VIDEO_LECTURES, allSubjectMarathon: ALL_SUBJECT_MARATHON }, { headers: MOBILE_PRIVATE_HEADERS });
}
