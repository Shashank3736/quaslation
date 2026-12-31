"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentProfile } from "@/lib/auth/server";
import { hasWorkspace } from "@/lib/auth/workspaces";
import { chapter, chapterRelease, comment, commentReaction, communityReport, moderationAction, novel, novelFavorite, profileVisibility, review } from "@/lib/db/schema";
import { CACHE_TAGS } from "@/lib/cache";

type CommunityResult = { success: true } | { success: false; error: string };
const reactionKinds = ["LIKE", "LOVE", "LAUGH", "WOW"] as const;
type ReactionKind = typeof reactionKinds[number];
type ReportTarget = "COMMENT" | "REVIEW";
type ReportReason = "SPOILER" | "HARASSMENT" | "SPAM" | "OTHER";

function positiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function setNovelFavorite(data: { novelId: number; slug: string; favorite: boolean }): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor) return { success: false, error: "Sign in to manage favorites." };
  if (!data || !positiveId(data.novelId) || typeof data.slug !== "string" || typeof data.favorite !== "boolean") return { success: false, error: "Invalid favorite." };
  const [book] = await db.select({ slug: novel.slug }).from(novel)
    .where(and(eq(novel.id, data.novelId), eq(novel.slug, data.slug))).limit(1);
  if (!book) return { success: false, error: "Novel unavailable." };
  if (data.favorite) await db.insert(novelFavorite).values({ profileId: actor.id, novelId: data.novelId }).onConflictDoNothing();
  else await db.delete(novelFavorite).where(and(eq(novelFavorite.profileId, actor.id), eq(novelFavorite.novelId, data.novelId)));
  revalidatePath("/user-profile");
  revalidatePath("/novels");
  revalidatePath(`/novels/${book.slug}`);
  updateTag(CACHE_TAGS.catalog.all);
  revalidatePath(`/readers/${encodeURIComponent(actor.id)}`);
  return { success: true };
}

export async function reactToComment(data: { commentId: number; kind: ReactionKind }): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor) return { success: false, error: "Sign in to react." };
  if (!data || !positiveId(data.commentId) || !reactionKinds.includes(data.kind)) return { success: false, error: "Invalid reaction." };
  const [target] = await db.select({ chapterId: comment.chapterId, slug: chapter.slug, novelSlug: novel.slug })
    .from(comment).innerJoin(chapter, eq(chapter.id, comment.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
    .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
    .where(and(eq(comment.id, data.commentId), eq(comment.isHidden, false), isNotNull(chapter.publishedAt))).limit(1);
  if (!target) return { success: false, error: "Discussion unavailable." };
  const [existing] = await db.select({ kind: commentReaction.kind }).from(commentReaction)
    .where(and(eq(commentReaction.commentId, data.commentId), eq(commentReaction.profileId, actor.id))).limit(1);
  if (existing?.kind === data.kind) {
    await db.delete(commentReaction).where(and(eq(commentReaction.commentId, data.commentId), eq(commentReaction.profileId, actor.id)));
  } else {
    await db.insert(commentReaction).values({ commentId: data.commentId, profileId: actor.id, kind: data.kind })
      .onConflictDoUpdate({ target: [commentReaction.commentId, commentReaction.profileId], set: { kind: data.kind } });
  }
  revalidatePath(`/novels/${target.novelSlug}/${target.slug}`);
  return { success: true };
}

export async function saveNovelReview(data: { novelId: number; rating: number; content: string }): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor) return { success: false, error: "Sign in to review a novel." };
  if (!data || typeof data.content !== "string") return { success: false, error: "Invalid review." };
  const content = data.content.trim();
  if (!positiveId(data.novelId) || !Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5 || content.length > 4000)
    return { success: false, error: "Choose a rating from 1 to 5 and keep the review under 4,000 characters." };
  const [book] = await db.select({ slug: novel.slug }).from(novel).where(eq(novel.id, data.novelId)).limit(1);
  if (!book) return { success: false, error: "Novel unavailable." };
  await db.insert(review).values({ novelId: data.novelId, profileId: actor.id, rating: data.rating, content: content || null })
    .onConflictDoUpdate({ target: [review.profileId, review.novelId], set: {
      rating: data.rating, content: content || null, updatedAt: new Date(),
    } });
  revalidatePath(`/novels/${book.slug}`);
  revalidatePath("/novels");
  updateTag(CACHE_TAGS.catalog.all);
  revalidatePath(`/readers/${encodeURIComponent(actor.id)}`);
  return { success: true };
}

export async function reportCommunityContent(data: {
  target: ReportTarget; targetId: number; reason: ReportReason; details: string;
}): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor) return { success: false, error: "Sign in to report content." };
  if (!data || typeof data.details !== "string" || !positiveId(data.targetId) || !["COMMENT", "REVIEW"].includes(data.target) ||
      !["SPOILER", "HARASSMENT", "SPAM", "OTHER"].includes(data.reason) || data.details.trim().length > 1000)
    return { success: false, error: "Invalid report." };
  if (data.target === "COMMENT") {
    const [target] = await db.select({ id: comment.id, ownerId: comment.userId })
      .from(comment).innerJoin(chapter, eq(chapter.id, comment.chapterId))
      .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
      .where(and(eq(comment.id, data.targetId), eq(comment.isHidden, false), isNotNull(chapter.publishedAt))).limit(1);
    if (!target || target.ownerId === actor.id) return { success: false, error: "Discussion unavailable." };
  } else {
    const [target] = await db.select({ id: review.id, ownerId: review.profileId }).from(review)
      .innerJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
      .where(and(eq(review.id, data.targetId), eq(review.isHidden, false),
        eq(profileVisibility.profilePublic, true), eq(profileVisibility.reviewsPublic, true))).limit(1);
    if (!target || target.ownerId === actor.id) return { success: false, error: "Review unavailable." };
  }
  try {
    await db.insert(communityReport).values({
      target: data.target, targetId: data.targetId, reporterId: actor.id,
      reason: data.reason, details: data.details.trim() || null,
    }).onConflictDoNothing();
  } catch {
    return { success: false, error: "Could not submit the report." };
  }
  revalidatePath("/moderation");
  return { success: true };
}

export async function moderateCommunityContent(data: {
  target: ReportTarget; targetId: number; kind: "HIDE" | "RESTORE" | "REMOVE_RATING" | "RESTORE_RATING";
  reason: string; reportId?: number;
}): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor || !(await hasWorkspace(actor.id, "moderator"))) return { success: false, error: "Moderator access required." };
  if (!data || !["COMMENT", "REVIEW"].includes(data.target) || !["HIDE", "RESTORE", "REMOVE_RATING", "RESTORE_RATING"].includes(data.kind) || typeof data.reason !== "string")
    return { success: false, error: "Invalid moderation action." };
  const reason = data.reason.trim();
  if (!positiveId(data.targetId) || reason.length < 3 || reason.length > 1000) return { success: false, error: "Add a short moderation reason." };
  const ratingAction = data.kind === "REMOVE_RATING" || data.kind === "RESTORE_RATING";
  if (ratingAction && data.target !== "REVIEW") return { success: false, error: "Ratings belong to reviews." };
  // The audit enum uses RESTORE for both content and ratings.
  const auditReason = data.kind === "RESTORE_RATING" ? `Rating restored. ${reason}` : reason;
  if (auditReason.length > 1000) return { success: false, error: "Shorten the moderation reason." };
  try {
    await db.transaction(async tx => {
      if (positiveId(data.reportId)) {
        const [open] = await tx.select({ id: communityReport.id }).from(communityReport)
          .where(and(eq(communityReport.id, data.reportId), eq(communityReport.state, "OPEN"),
            eq(communityReport.target, data.target), eq(communityReport.targetId, data.targetId))).for("update").limit(1);
        if (!open) throw new Error("Report is no longer open.");
      }
      if (data.target === "COMMENT") {
        const [target] = await tx.select({ id: comment.id, chapterId: comment.chapterId })
          .from(comment).where(eq(comment.id, data.targetId)).limit(1);
        if (!target) throw new Error("Content not found.");
        const hidden = data.kind === "HIDE";
        await tx.update(comment).set({ isHidden: hidden, updatedAt: new Date() }).where(eq(comment.id, target.id));
      } else {
        const [target] = await tx.select({ id: review.id }).from(review).where(eq(review.id, data.targetId)).limit(1);
        if (!target) throw new Error("Content not found.");
        const change = ratingAction ? { ratingRemoved: data.kind === "REMOVE_RATING" } : { isHidden: data.kind === "HIDE" };
        await tx.update(review).set({ ...change, updatedAt: new Date() }).where(eq(review.id, target.id));
      }
      await tx.insert(moderationAction).values({
        actorId: actor.id, target: data.target, targetId: data.targetId,
        reportId: positiveId(data.reportId) ? data.reportId : null,
        kind: data.kind === "RESTORE_RATING" ? "RESTORE" : data.kind, reason: auditReason,
      });
      if (positiveId(data.reportId)) await tx.update(communityReport).set({
        state: "RESOLVED", resolvedAt: new Date(), resolvedBy: actor.id,
      }).where(eq(communityReport.id, data.reportId));
    });
    revalidatePath("/moderation");
    revalidatePath("/admin/comments");
    revalidatePath("/admin/reports");
    revalidatePath("/novels", "layout");
    updateTag(CACHE_TAGS.catalog.all);
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Could not moderate this content." };
  }
}

export async function resolveCommunityReport(data: { reportId: number; state: "RESOLVED" | "DISMISSED"; reason: string }): Promise<CommunityResult> {
  const actor = await getCurrentProfile();
  if (!actor || !(await hasWorkspace(actor.id, "moderator"))) return { success: false, error: "Moderator access required." };
  if (!data || !["RESOLVED", "DISMISSED"].includes(data.state) || typeof data.reason !== "string")
    return { success: false, error: "Invalid report decision." };
  const reason = data.reason.trim();
  if (!positiveId(data.reportId) || reason.length < 3 || reason.length > 1000) return { success: false, error: "Add a short resolution reason." };
  const kind = data.state === "RESOLVED" ? "RESOLVE_REPORT" : "DISMISS_REPORT";
  try {
    await db.transaction(async tx => {
      const [report] = await tx.select().from(communityReport)
        .where(and(eq(communityReport.id, data.reportId), eq(communityReport.state, "OPEN"))).for("update").limit(1);
      if (!report) throw new Error("Report is no longer open.");
      await tx.update(communityReport).set({ state: data.state, resolvedAt: new Date(), resolvedBy: actor.id }).where(eq(communityReport.id, report.id));
    await tx.insert(moderationAction).values({
      actorId: actor.id, target: report.target, targetId: report.targetId,
      reportId: report.id, kind, reason,
    });
    });
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Could not update this report." };
  }
  revalidatePath("/moderation");
  return { success: true };
}
