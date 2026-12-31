import { z } from "zod";
import type { ReaderChapterLink } from "./reader";

export const preferences = z.object({
  font: z.enum(["Literary", "Sans", "Classic", "Mono"]),
  theme: z.enum(["System", "Light", "Sepia", "Dark"]),
  size: z.int().min(14).max(36),
  line: z.int().min(130).max(240),
  gap: z.int().min(0).max(24),
  width: z.int().min(36).max(88),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = { font: "Literary", theme: "System", size: 20, line: 180, gap: 10, width: 64 };
const id = z.int().positive().max(2147483647);
export const positionSchema = z.object({
  novelId: id, chapterId: id, revisionId: id,
  paragraph: z.int().min(0).max(1000000),
  anchor: z.string().regex(/^[a-f0-9]{32}(-repeat)?$/),
  percent: z.int().min(0).max(100),
});
export type Position = z.infer<typeof positionSchema>;
export const bookSchema = z.object({
  novelId: id, title: z.string(), slug: z.string(), chapterSlug: z.string(),
  thumbnail: z.string().nullable().optional(),
  serial: z.number(), number: z.number(),
});
export type Book = z.infer<typeof bookSchema>;
export const entrySchema = bookSchema.merge(positionSchema).extend({ version: id, updatedAt: z.number() });
export type Entry = z.infer<typeof entrySchema>;
export type ReadingEntry = Entry & { nextChapter?: ReaderChapterLink | null };
export type ReadingStatusItem = {
  novelId: number;
  serial: number;
  nextChapter: ReaderChapterLink | null;
};
export type AccountState = {
  entries: ReadingEntry[];
  settings: Preferences;
  settingsVersion: number;
};

const version = z.int().nonnegative().max(2147483646);
export const mutation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("settings"), settings: preferences, version }),
  z.object({ kind: z.literal("progress"), point: positionSchema, version,
    intent: z.enum(["read", "replace", "import", "replaceImport"]) }),
]);
export type Mutation = z.infer<typeof mutation>;

export function chapterProgressPercent(
  article: Pick<DOMRect, "top" | "bottom" | "height">,
  readingLine: number,
  viewportHeight: number,
  remainingScroll: number,
) {
  // scrollHeight is rounded, but scrollY and the article bounds can be fractional.
  if (remainingScroll <= 1 && article.height > 0 && article.bottom > 0 && article.bottom <= viewportHeight + 1) {
    return 100;
  }
  return Math.max(0, Math.min(100, Math.round((readingLine - article.top) / Math.max(1, article.height) * 100)));
}

export function isEarlier(saved: Entry | undefined, serial: number, point: Position) {
  if (!saved) return false;
  if (saved.serial > serial) return true;
  if (saved.chapterId !== point.chapterId || saved.revisionId !== point.revisionId) return false;
  return saved.paragraph > point.paragraph ||
    (saved.paragraph === point.paragraph && saved.percent > point.percent);
}

// Repeated passages are safe only within the same immutable revision.
export function resolvePassage(anchors: string[], saved: Position, revisionId: number) {
  if (saved.revisionId === revisionId && anchors[saved.paragraph] === saved.anchor) return saved.paragraph;
  if (saved.anchor.endsWith("-repeat")) return -1;
  return anchors.indexOf(saved.anchor);
}
