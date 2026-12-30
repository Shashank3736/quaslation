import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { CACHE_SCOPE, CACHE_TAGS } from "@/lib/cache";
import "server-only";

export const getNovelList = unstable_cache(async () => {
  return await db.query.novel.findMany({
    columns: {
      id: true,
      title: true,
      publishedAt: true,
      originalTitle: true,
      originalLanguage: true,
      workType: true,
      originalStatus: true,
      translationStatus: true,
      totalChapterCount: true,
    },
    with: {
      terms: { with: { term: { columns: { kind: true } } } },
      credits: { columns: { id: true } },
      sources: { columns: { id: true } },
    },
    orderBy: (novelTable) => novelTable.title
  })
}, [CACHE_SCOPE], {
  revalidate: 7*24*3600,
  tags: [CACHE_TAGS.novel.list, CACHE_TAGS.novel.create]
});
