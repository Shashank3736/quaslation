import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/server";
import { getCachedCatalogNovels, recommendCatalogNovels } from "@/lib/db/catalog";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parseId = (value: string | null) => value && /^\d{1,10}$/.test(value) ? Number(value) : undefined;
  const currentNovelId = parseId(url.searchParams.get("current"));
  const viewer = await getCurrentProfile();
  const [catalog, novels] = await Promise.all([
    getCachedCatalogNovels(),
    recommendCatalogNovels({ currentNovelId, viewerId: viewer?.id, count: 300 }),
  ]);
  const context = catalog.find(item => item.id === currentNovelId);
  const contextTerms = context ? [...context.genres, ...context.tags].map(term => term.label) : [];
  return NextResponse.json({ signedIn: !!viewer, contextTerms, items: novels.map(item => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    thumbnail: item.thumbnail,
    description: item.richText.text.slice(0, 260),
    genres: item.genres.map(term => term.label),
    tags: item.tags.slice(0, 4).map(term => term.label),
    translationStatus: item.translationStatus,
    publishedChapterCount: item.publishedChapterCount,
    publicChapterCount: item.publicChapterCount,
    totalChapterCount: item.totalChapterCount,
    publicProgress: item.publicProgress,
    nextUnlockAt: item.nextUnlockAt,
    ratingAverage: item.ratingAverage,
    ratingCount: item.ratingCount,
    staffPick: Boolean(item.staffPick),
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}
