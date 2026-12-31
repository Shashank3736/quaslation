import "server-only";
import { db } from "."
import { chapter, chapterRevision, chapterRelease, novel, richText, profile as profileTable, volume } from "./schema";
import { and, desc, eq, gte, isNotNull, lte, sql, } from "drizzle-orm";
import {
  createCachedQuery,
  CACHE_PRESETS,
  CACHE_TAGS
} from "@/lib/cache";


// Never move an early chapter's full text into metadata, pagination data,
// or a guest client component, even for very short chapters.
const gated = sql<boolean>`(${chapterRelease.publicAt} > now())`;
const excerpt = sql<string>`left(${richText.text}, least(240, length(${richText.text}) / 4))`;
const listText = sql<string>`case when ${gated} then ${excerpt} else left(${richText.text}, 400) end`;
const releaseTime = sql<Date>`case when ${gated} then ${chapterRelease.releasedAt} else ${chapterRelease.publicAt} end`.mapWith(chapterRelease.publicAt);

// Internal query function for releases
async function _getReleases({ skip = 0, premium = false }) {
  return db.select({
    number: chapter.number,
    title: chapter.title,
    novel: {
      title: novel.title,
      slug: novel.slug,
    },
    slug: chapter.slug,
    description: listText,
    publishedAt: releaseTime,
    publicAt: chapterRelease.publicAt,
    createdAt: chapter.createdAt,
  }).from(chapter)
    .where(
      and(
        eq(gated, premium === true),
        isNotNull(chapter.publishedAt)
      )
    ).orderBy(
      desc(releaseTime), desc(chapter.serial), desc(chapter.id)
    ).innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .innerJoin(novel, eq(chapter.novelId, novel.id))
    .innerJoin(richText, eq(chapter.richTextId, richText.id)
    ).offset(skip).limit(10);
}

// Keep the list short-lived as a fallback if a refresh is interrupted.
export const getReleases = createCachedQuery(
  _getReleases,
  {
    revalidate: 60,
    tags: [CACHE_TAGS.releases.all, CACHE_TAGS.chapter.all],
  },
  ['releases']
);

// Internal query function for chapter slugs
async function _getChapterSlugMany() {
  return await db.select({
    chapter: chapter.slug,
    slug: novel.slug,
  }).from(chapter)
    .where(isNotNull(chapter.publishedAt))
    .orderBy(desc(chapter.publishedAt), desc(chapter.createdAt))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
}

// Cached version with dynamic preset (12 hours)
export const getChapterSlugMany = createCachedQuery(
  _getChapterSlugMany,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['chapter-slugs']
);

// Internal query function for novel by ID
async function _getNovel(id: number) {
  return db.query.novel.findFirst({
    where: eq(novel.id, id)
  });
}

// Cached version with dynamic preset (12 hours)
export const getNovel = createCachedQuery(
  _getNovel,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.novel.all],
  },
  ['novel-by-id']
);

// Internal query function for novel list
async function _getNovelList() {
  return db.select({
    slug: novel.slug,
    title: novel.title,
    id: novel.id,
  }).from(novel).orderBy(novel.title)
}

// Cached version with dynamic preset (12 hours)
export const getNovelList = createCachedQuery(
  _getNovelList,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.novel.list],
  },
  ['novel-list']
);

// Internal query function for novel by slug
export const getPublicNovelSlugs = createCachedQuery(async () =>
  db.selectDistinct({ slug: novel.slug }).from(novel)
    .innerJoin(chapter, eq(chapter.novelId, novel.id))
    .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .where(and(isNotNull(chapter.publishedAt), sql`${chapterRelease.publicAt} <= now()`)),
  { revalidate: 60, tags: [CACHE_TAGS.chapter.all, CACHE_TAGS.novel.all] },
  ["public-novel-slugs"]);

async function _getNovelBySlug(slug: string) {
  const data = await db.select({
    id: novel.id,
    description: {
      html: richText.html,
      text: richText.text
    },
    title: novel.title,
    thumbnail: novel.thumbnail,
  }).from(novel).where(eq(novel.slug, slug)).innerJoin(richText, eq(novel.richTextId, richText.id))
  return data[0]
}

// Cached version with dynamic preset (12 hours)
export const getNovelBySlug = createCachedQuery(
  _getNovelBySlug,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.novel.all],
  },
  ['novel-by-slug']
);

// Internal query function for novel volumes
async function _getNovelVolumes(novelId: number) {
  return db.select().from(volume).where(eq(volume.novelId, novelId))
}

// Cached version with dynamic preset (12 hours)
export const getNovelVolumes = createCachedQuery(
  _getNovelVolumes,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.volume.all],
  },
  ['novel-volumes']
);

// Internal query function for novel chapters
async function _getNovelChapters(novelId: number) {
  return db.select({
    slug: chapter.slug,
    title: chapter.title,
    volume: {
      number: volume.number,
      title: volume.title
    },
    number: chapter.number,
    premium: gated,
    publicAt: chapterRelease.publicAt,
  }).from(chapter).innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .where(and(eq(chapter.novelId, novelId), isNotNull(chapter.publishedAt)))
    .innerJoin(volume, eq(chapter.volumeId, volume.id))
    .orderBy(chapter.serial)
}

// Published titles and labels only. Search never receives chapter bodies.
export const getNovelChapters = createCachedQuery(
  _getNovelChapters,
  {
    revalidate: 60,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['novel-chapters']
);

// Internal query function for chapter by slug
export async function getChapterBySlug(slug: string, novelSlug: string, member = false) {
  const previousChapterSubquery = db
    .select({
      title: chapter.title,
      number: chapter.number,
      nextSerial: sql<typeof chapter.serial>`${chapter.serial} + 1`.as('next_serial'),
      novelId: chapter.novelId,
      slug: chapter.slug,
    })
    .from(chapter)
    .where(isNotNull(chapter.publishedAt))
    .as('previous_chapter');

  const nextChapterSubquery = db
    .select({
      title: chapter.title,
      number: chapter.number,
      prevSerial: sql<typeof chapter.serial>`${chapter.serial} - 1`.as('prev_serial'),
      novelId: chapter.novelId,
      slug: chapter.slug,
    })
    .from(chapter)
    .where(isNotNull(chapter.publishedAt))
    .as('next_chapter');

  const data = await db.select({
    id: chapter.id,
    revisionId: chapterRevision.id,
    number: chapter.number,
    title: chapter.title,
    premium: gated,
    releasedAt: chapterRelease.releasedAt,
    publicAt: chapterRelease.publicAt,
    content: member ? richText.html : sql<string | null>`case when not ${gated} then ${richText.html} end`,
    textContent: listText,
    serial: chapter.serial,
    novelId: chapter.novelId,
    novelTitle: novel.title,
    novelThumbnail: novel.thumbnail,
    volumeNumber: volume.number,
    slug: chapter.slug,
    previous: {
      slug: previousChapterSubquery.slug,
      title: previousChapterSubquery.title,
      number: previousChapterSubquery.number,
    },
    next: {
      slug: nextChapterSubquery.slug,
      title: nextChapterSubquery.title,
      number: nextChapterSubquery.number,
    }
  })
    .from(chapter)
    .innerJoin(chapterRevision, and(eq(chapterRevision.chapterId, chapter.id), eq(chapterRevision.live, true)))
    .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .where(and(eq(chapter.slug, slug), eq(novel.slug, novelSlug), isNotNull(chapter.publishedAt)))
    .innerJoin(richText, eq(chapter.richTextId, richText.id))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
    .innerJoin(volume, eq(volume.id, chapter.volumeId))
    .leftJoin(
      previousChapterSubquery,
      and(
        eq(chapter.serial, previousChapterSubquery.nextSerial),
        eq(chapter.novelId, previousChapterSubquery.novelId),
      )
    )
    .leftJoin(
      nextChapterSubquery,
      and(
        eq(chapter.serial, nextChapterSubquery.prevSerial),
        eq(chapter.novelId, nextChapterSubquery.novelId)
      )
    )
  return data[0]
}

// Internal query function for chapters between serial numbers
async function _getNovelChaptersBetweenSerial({ novelId, first, last }: { novelId: number, first: number, last: number }) {
  return db.select({
    slug: chapter.slug
  }).from(chapter)
    .where(and(gte(chapter.serial, first), lte(chapter.serial, last), eq(chapter.novelId, novelId), isNotNull(chapter.publishedAt)))
}

// Cached version with dynamic preset (12 hours)
export const getNovelChaptersBetweenSerial = createCachedQuery(
  _getNovelChaptersBetweenSerial,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['chapters-between-serial']
);

// Internal query function for novel first chapter
async function _getNovelFirstChapter(novelId: number) {
  const data = await db.select({
    slug: chapter.slug,
    novel: novel.slug,
  }).from(chapter)
    .where(and(eq(chapter.novelId, novelId), isNotNull(chapter.publishedAt)))
    .innerJoin(novel, eq(chapter.novelId, novel.id))
    .orderBy(chapter.serial)
    .limit(1)

  return data[0]
}

// Cached version with dynamic preset (12 hours)
export const getNovelFirstChapter = createCachedQuery(
  _getNovelFirstChapter,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['novel-first-chapter']
);

// Internal query function for novel last chapter
async function _getNovelLastChapter(novelId: number) {
  const data = await db.select({
    slug: chapter.slug,
    novel: novel.slug,
  }).from(chapter)
    .where(and(eq(chapter.novelId, novelId), isNotNull(chapter.publishedAt)))
    .innerJoin(novel, eq(chapter.novelId, novel.id))
    .orderBy(desc(chapter.serial))
    .limit(1);

  return data.at(0)
}

// Cached version with dynamic preset (12 hours)
export const getNovelLastChapter = createCachedQuery(
  _getNovelLastChapter,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['novel-last-chapter']
);

// Internal query function for chapters (admin)
async function _getChapters({ novelId, skip = 0, limit = 25 }: { novelId?: number, skip?: number, limit?: number }) {
  const data = db.select({
    id: chapter.id,
    serial: chapter.serial,
    slug: chapter.slug,
    number: chapter.number,
    title: sql<string>`coalesce(${chapterRevision.title}, ${chapter.title})`,
    state: chapterRevision.state,
    revision: chapterRevision.number,
    selected: sql<number | null>`(select r.number from "ChapterRevision" r where r."chapterId" = ${chapter.id} and r.selected)`,
    publishedAt: chapter.publishedAt,
    premium: sql<boolean>`coalesce(${gated}, true)`,
    novel: {
      title: novel.title,
      id: novel.id,
      slug: novel.slug,
    }
  }).from(chapter).innerJoin(novel, eq(chapter.novelId, novel.id))
    .leftJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .leftJoin(chapterRevision, and(eq(chapterRevision.chapterId, chapter.id),
      sql`${chapterRevision.number} = (select max(r.number) from "ChapterRevision" r where r."chapterId" = ${chapter.id})`))
  if (novelId) data.where(eq(chapter.novelId, novelId)).orderBy(desc(chapter.serial))
  else data.orderBy(desc(chapter.createdAt))

  return await data.limit(limit).offset(skip);
}

// Cached version with realtime preset (30 seconds) for admin
export const getChapters = createCachedQuery(
  _getChapters,
  {
    revalidate: CACHE_PRESETS.realtime.revalidate,
    tags: [CACHE_TAGS.chapter.all, CACHE_TAGS.chapter.admin],
  },
  ['chapters-admin']
);

// Internal query function for latest chapter
async function _getLatestChapter(novelId: number) {
  try {
    const data = await db.select({
      serial: chapter.serial,
      number: chapter.number,
      volume: volume.number,
      novel: novel.title
    })
      .from(chapter)
      .where(eq(chapter.novelId, novelId))
      .innerJoin(volume, eq(chapter.volumeId, volume.id))
      .innerJoin(novel, eq(chapter.novelId, novel.id))
      .orderBy(desc(chapter.serial))
      .limit(1)

    return data.at(0);
  } catch (error) {
    console.error(error)
    throw new Error("Something seems wrong.");
  }
}

// Cached version with realtime preset (30 seconds) for admin
export const getLatestChapter = createCachedQuery(
  _getLatestChapter,
  {
    revalidate: CACHE_PRESETS.realtime.revalidate,
    tags: [CACHE_TAGS.chapter.all],
  },
  ['latest-chapter']
);

// Internal query function for novel from ID
async function _getNovelFromId(id: number) {
  return (await db.select().from(novel).where(eq(novel.id, id))).at(0)
}

// Cached version with dynamic preset (12 hours)
export const getNovelFromId = createCachedQuery(
  _getNovelFromId,
  {
    revalidate: CACHE_PRESETS.dynamic.revalidate,
    tags: [CACHE_TAGS.novel.all],
  },
  ['novel-from-id']
);

// Internal query function for user role
async function _getUserRole(id: string) {
  const data = await db
    .select({ role: profileTable.role })
    .from(profileTable)
    .where(eq(profileTable.id, id))
    .limit(1);

  return data.at(0)?.role ?? "MEMBER"
}

// Cached version with frequent preset (1 hour) using config factory for dynamic tags
export const getUserRole = createCachedQuery(
  _getUserRole,
  (id: string) => ({
    revalidate: CACHE_PRESETS.frequent.revalidate,
    tags: [CACHE_TAGS.role.byUser(id)],
  }),
  ['user-role']
);

export const publicFeed = createCachedQuery(async (novelSlug?: string) => db.select({
  slug: chapter.slug, number: chapter.number, volume: volume.number,
  novel: novel.title, novelSlug: novel.slug, publicAt: chapterRelease.publicAt,
  description: sql<string>`left(${richText.text}, 255)`,
}).from(chapterRelease)
  .innerJoin(chapter, eq(chapter.id, chapterRelease.chapterId))
  .innerJoin(novel, eq(novel.id, chapter.novelId))
  .innerJoin(volume, eq(volume.id, chapter.volumeId))
  .innerJoin(richText, eq(richText.id, chapter.richTextId))
  .where(and(isNotNull(chapter.publishedAt), sql`${chapterRelease.publicAt} between now() - interval '30 days' and now()`,
    novelSlug ? eq(novel.slug, novelSlug) : undefined))
  .orderBy(desc(chapterRelease.publicAt), desc(chapter.serial)),
{ revalidate: 60, tags: [CACHE_TAGS.chapter.updateFree, CACHE_TAGS.chapter.all] }, ["public-feed"]);
