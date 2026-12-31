import "server-only";
import { and, asc, count, desc, eq, exists, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { CACHE_TAGS, createCachedQuery } from "@/lib/cache";
import {
  catalogTerm, chapter, chapterRelease, novel, novelFavorite, novelFollow, novelTerm,
  novelCredit, profileVisibility, readingProgress, review,
} from "@/lib/db/schema";

export type CatalogFilters = { q?: string; genre?: string; tag?: string; status?: string };

export const hasPublishedChapter = () => exists(db.select({ id: chapter.id }).from(chapter)
  .where(and(eq(chapter.novelId, novel.id), isNotNull(chapter.publishedAt))));

export async function listCatalogNovels(filters: CatalogFilters = {}) {
  const q = filters.q?.trim().slice(0, 100);
  const pattern = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : undefined;
  const search = pattern ? or(
    ilike(novel.title, pattern),
    ilike(novel.originalTitle, pattern),
    sql<boolean>`EXISTS (SELECT 1 FROM unnest(${novel.alternateTitles}) AS alias(value) WHERE alias.value ILIKE ${pattern})`,
    exists(db.select({ id: novelCredit.id }).from(novelCredit)
      .where(and(eq(novelCredit.novelId, novel.id), ilike(novelCredit.name, pattern)))),
    exists(db.select({ id: novelTerm.termId }).from(novelTerm).innerJoin(catalogTerm, eq(catalogTerm.id, novelTerm.termId))
      .where(and(eq(novelTerm.novelId, novel.id), ilike(catalogTerm.label, pattern))))
  ) : undefined;
  const termFilter = (kind: "GENRE" | "TAG", slug: string | undefined) => slug
    ? exists(db.select({ id: novelTerm.termId }).from(novelTerm).innerJoin(catalogTerm, eq(catalogTerm.id, novelTerm.termId))
      .where(and(eq(novelTerm.novelId, novel.id), eq(catalogTerm.kind, kind), eq(catalogTerm.slug, slug))))
    : undefined;
  const status = ["UNKNOWN", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"].includes(filters.status ?? "")
    ? filters.status as (typeof novel.$inferSelect)["translationStatus"] : undefined;

  // Resolve correlated predicates before Drizzle aliases the relational result.
  const matches = db.select({ id: novel.id }).from(novel).where(
    and(hasPublishedChapter(), search, termFilter("GENRE", filters.genre), termFilter("TAG", filters.tag), status ? eq(novel.translationStatus, status) : undefined));
  const rows = await db.query.novel.findMany({
    where: inArray(novel.id, matches),
    columns: {
      id: true, slug: true, title: true, thumbnail: true, originalTitle: true, alternateTitles: true,
      originalLanguage: true, workType: true, releaseYear: true, originalStatus: true,
      translationStatus: true, totalChapterCount: true,
    },
    with: {
      richText: { columns: { text: true } },
      terms: { with: { term: { columns: { id: true, kind: true, label: true, slug: true } } } },
      credits: { columns: { name: true, role: true, sortOrder: true }, orderBy: (credit, { asc }) => asc(credit.sortOrder) },
      sources: { columns: { label: true, url: true, sortOrder: true }, orderBy: (source, { asc }) => asc(source.sortOrder) },
      staffPick: { columns: { note: true, displayOrder: true } },
    },
    orderBy: (row, { asc }) => asc(row.title),
  });
  const ids = rows.map(row => row.id);
  if (!ids.length) return [];

  const [chapterStats, ratingStats, followStats, favoriteStats] = await Promise.all([
    db.select({
      novelId: chapter.novelId,
      published: count(),
      public: sql<number>`count(*) FILTER (WHERE ${chapterRelease.publicAt} <= now())::int`.mapWith(Number),
      nextUnlockAt: sql<Date | null>`min(${chapterRelease.publicAt}) FILTER (WHERE ${chapterRelease.publicAt} > now())`.mapWith(value => value ? new Date(value) : null),
      latestPublicAt: sql<Date | null>`max(${chapterRelease.publicAt}) FILTER (WHERE ${chapterRelease.publicAt} <= now())`.mapWith(value => value ? new Date(value) : null),
    }).from(chapter).innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
      .where(and(inArray(chapter.novelId, ids), isNotNull(chapter.publishedAt))).groupBy(chapter.novelId),
    db.select({
      novelId: review.novelId,
      average: sql<number>`avg(${review.rating})::float8`.mapWith(Number),
      count: count(),
      recent: sql<number>`count(*) FILTER (WHERE ${review.createdAt} >= now() - interval '30 days')::int`.mapWith(Number),
    })
      .from(review).innerJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
      .where(and(inArray(review.novelId, ids), eq(profileVisibility.profilePublic, true), eq(profileVisibility.reviewsPublic, true), eq(review.isHidden, false), eq(review.ratingRemoved, false)))
      .groupBy(review.novelId),
    db.select({ novelId: novelFollow.novelId, count: count(), recent: sql<number>`count(*) FILTER (WHERE ${novelFollow.createdAt} >= now() - interval '30 days')::int`.mapWith(Number) }).from(novelFollow)
      .where(inArray(novelFollow.novelId, ids)).groupBy(novelFollow.novelId),
    db.select({ novelId: novelFavorite.novelId, count: count(), recent: sql<number>`count(*) FILTER (WHERE ${novelFavorite.createdAt} >= now() - interval '30 days')::int`.mapWith(Number) }).from(novelFavorite)
      .where(inArray(novelFavorite.novelId, ids)).groupBy(novelFavorite.novelId),
  ]);
  const chapters = new Map(chapterStats.map(stat => [stat.novelId, stat]));
  const ratings = new Map(ratingStats.map(stat => [stat.novelId, stat]));
  const follows = new Map(followStats.map(stat => [stat.novelId, stat.count]));
  const favorites = new Map(favoriteStats.map(stat => [stat.novelId, stat.count]));

  return rows.map(row => {
    const chapterStat = chapters.get(row.id);
    const rating = ratings.get(row.id);
    const total = row.totalChapterCount;
    const publicCount = chapterStat?.public ?? 0;
    return {
      ...row,
      genres: row.terms.filter(({ term }) => term.kind === "GENRE").map(({ term }) => term),
      tags: row.terms.filter(({ term }) => term.kind === "TAG").map(({ term }) => term),
      warnings: row.terms.filter(({ term }) => term.kind === "WARNING").map(({ term }) => term),
      publishedChapterCount: chapterStat?.published ?? 0,
      publicChapterCount: publicCount,
      publicProgress: total !== null && total > 0 ? Math.min(100, Math.round(publicCount / total * 100)) : null,
      nextUnlockAt: chapterStat?.nextUnlockAt?.toISOString() ?? null,
      latestPublicAt: chapterStat?.latestPublicAt?.toISOString() ?? null,
      ratingAverage: rating?.average ?? null,
      ratingCount: rating?.count ?? 0,
      followCount: follows.get(row.id) ?? 0,
      favoriteCount: favorites.get(row.id) ?? 0,
      recentInterestCount: Math.max(followStats.find(stat => stat.novelId === row.id)?.recent ?? 0,
        favoriteStats.find(stat => stat.novelId === row.id)?.recent ?? 0, rating?.recent ?? 0),
    };
  });
}

export async function getCatalogTerms(kind: "GENRE" | "TAG") {
  return db.selectDistinct({ label: catalogTerm.label, slug: catalogTerm.slug }).from(catalogTerm)
    .innerJoin(novelTerm, eq(novelTerm.termId, catalogTerm.id))
    .innerJoin(chapter, eq(chapter.novelId, novelTerm.novelId))
    .where(and(eq(catalogTerm.kind, kind), isNotNull(chapter.publishedAt))).orderBy(asc(catalogTerm.label));
}

export const getCachedCatalogNovels = createCachedQuery(listCatalogNovels, {
  revalidate: 60,
  tags: [CACHE_TAGS.catalog.all, CACHE_TAGS.chapter.all],
}, ["catalog-novels"]);
export const getCachedCatalogTerms = createCachedQuery(getCatalogTerms, {
  revalidate: 60,
  tags: [CACHE_TAGS.catalog.all, CACHE_TAGS.chapter.all],
}, ["catalog-terms"]);

export async function recommendCatalogNovels({ currentNovelId, viewerId, historyNovelIds = [], count: limit = 3 }: {
  currentNovelId?: number;
  viewerId?: string | null;
  historyNovelIds?: number[];
  count?: number;
}) {
  const candidates = await getCachedCatalogNovels();
  const signalIds = new Set(historyNovelIds.filter(Number.isSafeInteger));
  if (viewerId) {
    const [favorites, follows, reviews, reading] = await Promise.all([
      db.select({ id: readingProgress.novelId }).from(readingProgress).where(eq(readingProgress.profileId, viewerId))
        .orderBy(desc(readingProgress.updatedAt)).limit(100),
      db.select({ id: novelFavorite.novelId }).from(novelFavorite).where(eq(novelFavorite.profileId, viewerId)).limit(100),
      db.select({ id: novelFollow.novelId }).from(novelFollow).where(eq(novelFollow.profileId, viewerId)).limit(100),
      db.select({ id: review.novelId }).from(review).where(and(eq(review.profileId, viewerId), sql`${review.rating} >= 4`)).limit(100),
    ]);
    for (const row of [...favorites, ...follows, ...reviews, ...reading]) signalIds.add(row.id);
  }
  const signals = candidates.filter(item => signalIds.has(item.id));
  const interest = new Map<string, number>();
  for (const item of signals) {
    for (const term of [...item.genres, ...item.tags]) interest.set(term.slug, (interest.get(term.slug) ?? 0) + 1);
  }
  return candidates
    .filter(item => item.id !== currentNovelId && (viewerId ? item.publishedChapterCount > 0 : item.publicChapterCount > 0))
    .map(item => {
      const overlap = [...item.genres, ...item.tags].reduce((score, term) => score + (interest.get(term.slug) ?? 0), 0);
      const ratingSignal = item.ratingCount ? Math.max(0, (item.ratingAverage ?? 0) - 3) * Math.min(item.ratingCount, 25) : 0;
      const recentSignal = Math.log1p(item.recentInterestCount) * 2;
      const releaseSignal = item.latestPublicAt ? Math.max(0, 30 - Math.floor((Date.now() - Date.parse(item.latestPublicAt)) / 86_400_000)) / 10 : 0;
      const staffSignal = item.staffPick ? 12 - Math.min(item.staffPick.displayOrder, 11) : 0;
      const score = staffSignal + overlap * 5 + Math.log1p(Math.max(item.followCount, item.favoriteCount, item.ratingCount)) + ratingSignal + recentSignal + releaseSignal;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, Math.max(0, Math.min(limit, 300)))
    .map(({ item }) => item);
}
