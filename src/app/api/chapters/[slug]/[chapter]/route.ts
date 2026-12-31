import { getCurrentProfile } from "@/lib/auth/server";
import { getReaderChapter } from "@/lib/reader-data";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStore });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; chapter: string }> }
) {
  const { slug, chapter: chapterSlug } = await params;
  if (!slug || !chapterSlug || slug.length > 300 || chapterSlug.length > 300) {
    return reply({ error: "Chapter unavailable." }, 400);
  }

  try {
    const profile = await getCurrentProfile();
    const chapter = await getReaderChapter(chapterSlug, slug, !!profile);
    if (!chapter) return reply({ error: "Chapter not found." }, 404);
    return reply({ chapter });
  } catch (error) {
    console.error("Error loading reader chapter:", error);
    return reply({ error: "Couldn’t load this chapter." }, 500);
  }
}
