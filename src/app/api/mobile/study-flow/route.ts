import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/mobile-auth";
import { STUDY_FLOW_DATA, SUBJECT_KEYS, SUBJECT_META, type SubjectKey } from "@/data/studyFlowData";

export async function GET(request: Request) {
  const session = (await getRequestSession(request))?.user;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "STUDENT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const params = new URL(request.url).searchParams;
  const subject = params.get("subject");
  const chapterId = params.get("chapter");

  if (!subject) {
    return NextResponse.json({
      subjects: SUBJECT_KEYS.map((key) => ({
        id: key,
        name: SUBJECT_META[key].label,
        chapters: STUDY_FLOW_DATA[key].chapters.map(({ id, title }) => ({ id, title })),
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!SUBJECT_KEYS.includes(subject as SubjectKey)) {
    return NextResponse.json({ error: "Unknown subject" }, { status: 404 });
  }
  const chapters = STUDY_FLOW_DATA[subject as SubjectKey].chapters;
  if (!chapterId) {
    return NextResponse.json({
      id: subject,
      name: SUBJECT_META[subject as SubjectKey].label,
      chapters: chapters.map(({ id, title }) => ({ id, title })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const chapter = chapters.find((item) => item.id === chapterId);
  if (!chapter) return NextResponse.json({ error: "Unknown chapter" }, { status: 404 });
  return NextResponse.json(
    { subject: SUBJECT_META[subject as SubjectKey].label, chapter },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
