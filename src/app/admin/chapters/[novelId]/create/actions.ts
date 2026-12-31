"use server";

import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/auth/server";
import { CACHE_TAGS } from "@/lib/cache";
import { db } from "@/lib/db";
import { chapter, chapterRevision, richText, volume } from "@/lib/db/schema";
import { slugify } from "@/lib/utils";

const fields = z.object({
  title: z.string().trim().min(1).max(500), content: z.string().max(200000).default(""),
  sourceText: z.string().max(200000).default(""),
  serial: z.number().int(), number: z.number(), volume: z.number(),
  sourceRef: z.string().trim().max(2000).optional(),
}).refine(values => values.content.trim() || values.sourceText.trim(), "Enter source text or a translation.");

export async function createChapter(novelId: number, input: z.infer<typeof fields>) {
  const admin = await requireAdminProfile();
  const values = fields.parse(input);
  const id = await db.transaction(async tx => {
    const [part] = await tx.select({ id: volume.id }).from(volume)
      .where(and(eq(volume.novelId, novelId), eq(volume.number, values.volume)));
    if (!part) throw new Error("Create the volume first.");

    // Reserve a reader-facing record. Content stays private until release.
    const [body] = await tx.insert(richText).values({ text: "", html: "", markdown: "" }).returning({ id: richText.id });
    const slug = `${slugify(values.title)}-${randomBytes(4).toString("hex")}-${values.volume}-${values.number}`;
    const [created] = await tx.insert(chapter).values({
      slug, novelId, volumeId: part.id, serial: values.serial, number: values.number,
      title: values.title, richTextId: body.id,
    }).returning({ id: chapter.id });
    await tx.insert(chapterRevision).values({
      chapterId: created.id, title: values.title, markdown: values.content, sourceRef: values.sourceRef || null,
      sourceText: values.sourceText, authorId: admin.id, contributors: [admin.id],
    });
    return created.id;
  });
  updateTag(CACHE_TAGS.chapter.all);
  revalidatePath(`/admin/chapters/${novelId}`);
  revalidatePath("/contribute");
  return id;
}
