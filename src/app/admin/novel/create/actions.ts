"use server";

import { z } from "zod";

import { requireAdminProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { novel as novelTable, richText as richTextTable } from "@/lib/db/schema";
import { markdownToHtml, markdownToText, slugify } from "@/lib/utils";
import { updateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache";
import { normalizeNovelCatalogInput, novelFormSchema } from "@/lib/novel-catalog-input";
import { syncNovelCatalog } from "@/lib/db/catalog-write";

export async function createNovel(values: z.infer<typeof novelFormSchema>):Promise<{ slug: string | false }> {
  const actor = await requireAdminProfile();
  try {
    const parsed = novelFormSchema.parse(values);
    const metadata = normalizeNovelCatalogInput(parsed);
    const data = await db.transaction(async tx => {
      const [richTextData] = await tx.insert(richTextTable).values({
        markdown: parsed.description,
        text: await markdownToText(parsed.description),
        html: await markdownToHtml(parsed.description)
      }).returning({ id: richTextTable.id });
      const [created] = await tx.insert(novelTable).values({
        slug: slugify(parsed.title),
        title: parsed.title,
        richTextId: richTextData.id,
        thumbnail: parsed.thumbnail || null,
        originalTitle: metadata.originalTitle,
        alternateTitles: metadata.alternateTitles,
        originalLanguage: metadata.originalLanguage,
        workType: metadata.workType,
        releaseYear: metadata.releaseYear,
        originalStatus: metadata.originalStatus,
        translationStatus: metadata.translationStatus,
        totalChapterCount: metadata.totalChapterCount,
      }).returning({ id: novelTable.id, slug: novelTable.slug });
      await syncNovelCatalog(tx, created.id, parsed, actor.id);
      return created;
    });

    // Invalidate novel list and all novel-related caches
    updateTag(CACHE_TAGS.novel.all);
    updateTag(CACHE_TAGS.novel.list);
    updateTag(CACHE_TAGS.novel.create);
    updateTag(CACHE_TAGS.catalog.all);

    return { slug: data.slug };
  } catch {
    return {
      slug: false
    }
  }
}
