"use server";

import { z } from "zod";

import { requireAdminProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { richText, novel as novelTable } from "@/lib/db/schema";
import { markdownToHtml, markdownToText } from "@/lib/utils";
import { eq } from "drizzle-orm";
import { CACHE_TAGS } from "@/lib/cache";
import { updateTag } from "next/cache";
import { Novel } from "./server";
import { normalizeNovelCatalogInput, novelFormSchema } from "@/lib/novel-catalog-input";
import { syncNovelCatalog } from "@/lib/db/catalog-write";

export const updateNovel = async (values: z.infer<typeof novelFormSchema>, oldData: Novel) => {
  const actor = await requireAdminProfile();
  try {
    const parsed = novelFormSchema.parse(values);
    const metadata = normalizeNovelCatalogInput(parsed);
    await db.transaction(async tx => {
      const stored = await tx.query.novel.findFirst({ where: eq(novelTable.id, oldData.id) });
      if (!stored || stored.richTextId !== oldData.richText.id) throw new Error("Novel content mismatch.");
      if(oldData.richText.markdown !== parsed.description) {
        await tx.update(richText).set({
          markdown: parsed.description,
          html: await markdownToHtml(parsed.description),
          text: await markdownToText(parsed.description)
        }).where(eq(richText.id, stored.richTextId));
      }

      await tx.update(novelTable).set({
        title: parsed.title,
        thumbnail: parsed.thumbnail || null,
        originalTitle: metadata.originalTitle,
        alternateTitles: metadata.alternateTitles,
        originalLanguage: metadata.originalLanguage,
        workType: metadata.workType,
        releaseYear: metadata.releaseYear,
        originalStatus: metadata.originalStatus,
        translationStatus: metadata.translationStatus,
        totalChapterCount: metadata.totalChapterCount,
      }).where(eq(novelTable.id, oldData.id));
      await syncNovelCatalog(tx, oldData.id, parsed, actor.id);
    });

    updateTag(CACHE_TAGS.catalog.all);
    updateTag(CACHE_TAGS.catalog.byNovel(oldData.id));
    updateTag(CACHE_TAGS.novel.list);
    updateTag(CACHE_TAGS.novel.all);
    updateTag("novel:update");
    updateTag(`novel:update:${oldData.slug}`);

    return {
      message: "ok"
    };
  } catch (error) {
    return {
      message: `Error: ${error}`
    }
  }
}
