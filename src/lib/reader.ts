import { z } from "zod";

export const readerChapterLinkSchema = z.object({
  slug: z.string(),
  title: z.string(),
  number: z.number(),
});

export type ReaderChapterLink = z.infer<typeof readerChapterLinkSchema>;

export const readerChapterSchema = z.object({
  id: z.int().positive(),
  revisionId: z.int().positive(),
  number: z.number(),
  serial: z.int(),
  slug: z.string(),
  title: z.string(),
  volumeNumber: z.number(),
  publishedAt: z.string().nullable(),
  publicAt: z.string().nullable(),
  html: z.string().nullable(),
  preview: z.string().nullable(),
  previous: readerChapterLinkSchema.nullable(),
  next: readerChapterLinkSchema.nullable(),
});

export type ReaderChapter = z.infer<typeof readerChapterSchema>;

export const readerChapterResponseSchema = z.object({
  chapter: readerChapterSchema,
});

export type ReaderNovel = {
  id: number;
  title: string;
  slug: string;
  thumbnail: string | null;
};

export function readerNovelPath(novelSlug: string) {
  return `/novels/${encodeURIComponent(novelSlug)}`;
}

export function readerChapterPath(novelSlug: string, chapterSlug: string) {
  return `${readerNovelPath(novelSlug)}/${encodeURIComponent(chapterSlug)}`;
}
