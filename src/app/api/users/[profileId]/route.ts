import { and, count, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasPublishedChapter } from "@/lib/db/catalog";
import { chapter, chapterRelease, comment, novel, novelFavorite, review } from "@/lib/db/schema";
import { publicProfile } from "@/lib/public-profile";

export async function GET(_request: Request, { params }: { params: Promise<{ profileId: string }> }) {
  try {
    const { profileId } = await params;
    const record = await publicProfile(profileId);
    if (!record) return NextResponse.json({ error: "Profile not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    const [favorites, reviews, stats] = await Promise.all([
      record.favoritesPublic ? db.select({ title: novel.title, slug: novel.slug }).from(novelFavorite)
        .innerJoin(novel, eq(novel.id, novelFavorite.novelId))
        .where(and(eq(novelFavorite.profileId, record.userId), hasPublishedChapter()))
        .orderBy(desc(novelFavorite.createdAt)).limit(100) : Promise.resolve([]),
      record.reviewsPublic ? db.select({ title: novel.title, slug: novel.slug, rating: review.rating,
        ratingRemoved: review.ratingRemoved, content: review.content, updatedAt: review.updatedAt })
        .from(review).innerJoin(novel, eq(novel.id, review.novelId))
        .where(and(eq(review.profileId, record.userId), eq(review.isHidden, false)))
        .orderBy(desc(review.updatedAt)).limit(100) : Promise.resolve([]),
      record.statsPublic ? Promise.all([
        db.select({ total: count() }).from(comment).innerJoin(chapter, eq(chapter.id, comment.chapterId))
          .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
          .where(and(eq(comment.userId, record.userId), eq(comment.isHidden, false), sql`${chapterRelease.publicAt} <= now()`)),
        db.select({ total: count() }).from(review).where(and(eq(review.profileId, record.userId), eq(review.isHidden, false))),
        db.select({ total: count() }).from(novelFavorite).innerJoin(novel, eq(novel.id, novelFavorite.novelId))
          .where(and(eq(novelFavorite.profileId, record.userId), hasPublishedChapter())),
      ]).then(rows => ({ comments: rows[0][0]?.total ?? 0, reviews: rows[1][0]?.total ?? 0, favorites: rows[2][0]?.total ?? 0 })) : Promise.resolve(null),
    ]);
    return NextResponse.json({
      profile: { displayName: record.displayName, avatarUrl: record.avatarUrl, bio: record.bio, profileUrl: record.profileUrl },
      favorites: record.favoritesPublic ? favorites : undefined,
      reviews: record.reviewsPublic ? reviews.map(({ rating, ratingRemoved, ...item }) => ({
        ...item, rating: ratingRemoved ? null : rating,
      })) : undefined,
      stats,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Error fetching public profile:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
