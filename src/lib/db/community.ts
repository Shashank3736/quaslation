import "server-only";

import { and, asc, desc, eq, inArray, lt, or } from "drizzle-orm";
import { db } from ".";
import { chapter, communityReport, comment, moderationAction, novel, profileVisibility, review } from "./schema";

export type OpenCommunityReport = {
  id: number; target: "COMMENT" | "REVIEW"; targetId: number; reason: string; details: string | null;
  createdAt: Date; content: string | null; rating: number | null; novelTitle: string | null;
  url: string | null; hidden: boolean; ratingRemoved: boolean;
};

export async function openCommunityReports(): Promise<OpenCommunityReport[]> {
  const rows = await db.select({ id: communityReport.id, target: communityReport.target,
    targetId: communityReport.targetId, reason: communityReport.reason, details: communityReport.details,
    createdAt: communityReport.createdAt }).from(communityReport)
    .where(eq(communityReport.state, "OPEN")).orderBy(asc(communityReport.createdAt)).limit(200);
  const commentIds = rows.filter(row => row.target === "COMMENT").map(row => row.targetId);
  const reviewIds = rows.filter(row => row.target === "REVIEW").map(row => row.targetId);
  const [comments, reviews] = await Promise.all([
    commentIds.length ? db.select({ id: comment.id, content: comment.content, hidden: comment.isHidden,
      title: novel.title, novelSlug: novel.slug, chapterSlug: chapter.slug }).from(comment)
      .innerJoin(chapter, eq(chapter.id, comment.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
      .where(inArray(comment.id, commentIds)) : Promise.resolve([]),
    reviewIds.length ? db.select({ id: review.id, content: review.content, rating: review.rating,
      ratingRemoved: review.ratingRemoved, hidden: review.isHidden, title: novel.title, slug: novel.slug })
      .from(review).innerJoin(novel, eq(novel.id, review.novelId)).where(inArray(review.id, reviewIds)) : Promise.resolve([]),
  ]);
  const commentById = new Map(comments.map(target => [target.id, target]));
  const reviewById = new Map(reviews.map(target => [target.id, target]));
  return rows.map(row => {
    if (row.target === "COMMENT") {
      const target = commentById.get(row.targetId);
      return { ...row, content: target?.content ?? null, rating: null, ratingRemoved: false, novelTitle: target?.title ?? null,
        url: target ? `/novels/${target.novelSlug}/${target.chapterSlug}` : null, hidden: target?.hidden ?? true };
    }
    const target = reviewById.get(row.targetId);
    return { ...row, content: target?.content ?? null, rating: target?.rating ?? null, ratingRemoved: target?.ratingRemoved ?? false,
      novelTitle: target?.title ?? null, url: target ? `/novels/${target.slug}` : null, hidden: target?.hidden ?? true };
  });
}

// Restoration must remain available after reports close or age out of the history.
export async function moderatedReviews(beforeId?: number) {
  const pageSize = 20;
  const rows = await db.select({
    id: review.id, title: novel.title, hidden: review.isHidden, ratingRemoved: review.ratingRemoved,
    content: review.content, rating: review.rating, shared: profileVisibility.reviewsPublic,
  }).from(review)
    .innerJoin(novel, eq(novel.id, review.novelId))
    .leftJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
    .where(and(or(eq(review.isHidden, true), eq(review.ratingRemoved, true)),
      beforeId ? lt(review.id, beforeId) : undefined))
    .orderBy(desc(review.id)).limit(pageSize + 1);
  return {
    items: rows.slice(0, pageSize).map(({ shared, content, rating, ...item }) => ({
      ...item, content: shared ? content : null, rating: shared ? rating : null,
    })),
    next: rows.length > pageSize ? rows[pageSize - 1].id : null,
  };
}

export async function recentModerationActions() {
  return db.select({ target: moderationAction.target, targetId: moderationAction.targetId,
    kind: moderationAction.kind, reason: moderationAction.reason, createdAt: moderationAction.createdAt })
    .from(moderationAction).orderBy(desc(moderationAction.createdAt), desc(moderationAction.id)).limit(100);
}
