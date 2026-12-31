import "server-only";
import { passages } from "./passages";
import { getChapterBySlug } from "./db/query";
import type { ReaderChapter, ReaderChapterLink } from "./reader";

type ChapterRow = NonNullable<Awaited<ReturnType<typeof getChapterBySlug>>>;

function toLink(value: { slug?: unknown; title?: unknown; number?: unknown } | null | undefined): ReaderChapterLink | null {
  if (!value || typeof value.slug !== "string" || !value.slug || typeof value.number !== "number") return null;
  return {
    slug: value.slug,
    title: typeof value.title === "string" ? value.title : "",
    number: value.number,
  };
}

export function toReaderChapter(row: ChapterRow): ReaderChapter {
  const html = row.content === null ? null : passages(row.content).html();
  return {
    id: row.id,
    revisionId: row.revisionId,
    number: row.number,
    serial: row.serial,
    slug: row.slug,
    title: row.title,
    volumeNumber: row.volumeNumber,
    publishedAt: row.releasedAt?.toISOString() ?? null,
    publicAt: row.publicAt?.toISOString() ?? null,
    html,
    preview: html === null ? row.textContent : null,
    previous: toLink(row.previous),
    next: toLink(row.next),
  };
}

export async function getReaderChapter(slug: string, novelSlug: string, member: boolean): Promise<ReaderChapter | null> {
  const row = await getChapterBySlug(slug, novelSlug, member);
  return row ? toReaderChapter(row) : null;
}
