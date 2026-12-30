import { db } from "@/lib/db";
import { chapter as chapterTable, chapterRelease, novel as novelTable } from "@/lib/db/schema";
import { eq, isNotNull, and, sql } from "drizzle-orm";
import { MetadataRoute } from "next";
import { CACHE_SCOPE } from "@/lib/cache";
import { unstable_cache } from "next/cache";

const getCache = unstable_cache(async () => {
  return await db.select({
    novel: novelTable.slug,
    chapter: chapterTable.slug,
    updatedAt: chapterTable.updatedAt
  })
  .from(chapterTable)
  .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapterTable.id))
  .where(and(isNotNull(chapterTable.publishedAt), sql`${chapterRelease.publicAt} <= now()`))
  .innerJoin(novelTable, eq(chapterTable.novelId, novelTable.id));
}, [CACHE_SCOPE], {
  tags: ["chapter:update:publish"],
  revalidate: 60
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://quaslation.com"
  const chapters = await getCache();
  
  return chapters.map(chapter => (
    {
      url: `${base}/novels/${chapter.novel}/${chapter.chapter}`,
      lastModified: chapter.updatedAt
    }
  ));
}

export const revalidate = 60;
