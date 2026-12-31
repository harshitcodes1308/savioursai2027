import { NextResponse } from "next/server";
import { EBOOK_SUBJECTS } from "@/data/ebooks-config";
import { EBOOK_PREVIEW_PAGES, ownsEbook } from "@/lib/ebook-access";
import { getRequestSession } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = (await getRequestSession(request))?.user;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "STUDENT") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { ebooksUnlocked: true, ebooksOwned: true },
  });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const books = EBOOK_SUBJECTS.map(({ id, name, description }) => ({
    id,
    name,
    description,
    coverUrl: new URL(`/ebook-covers/${id}.webp`, request.url).toString(),
    owned: ownsEbook(user, id),
  }));

  return NextResponse.json(
    { books, previewPages: EBOOK_PREVIEW_PAGES },
    { headers: { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" } },
  );
}
