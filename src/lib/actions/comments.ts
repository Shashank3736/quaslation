"use server";

import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/server";
import { hasWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { chapter, chapterRelease, comment as commentTable, commentReaction, moderationAction, novel } from "@/lib/db/schema";
import { publicAuthors, type PublicProfileFields } from "@/lib/public-profile";

export type CommentWithUser = {
  id: number;
  parentId: number | null;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  isHidden: boolean;
  isEdited: boolean;
  spoiler: boolean;
  novelId: number;
  user: PublicProfileFields;
  isOwner: boolean;
  reactions: Record<"LIKE" | "LOVE" | "LAUGH" | "WOW", number>;
  myReaction: "LIKE" | "LOVE" | "LAUGH" | "WOW" | null;
};

const emptyReactions = () => ({ LIKE: 0, LOVE: 0, LAUGH: 0, WOW: 0 });

export async function createComment(data: {
  content: string; novelId: number; chapterSlug: string; novelSlug: string;
  parentId?: number | null; spoiler?: boolean;
}) {
  try {
    const actor = await getCurrentProfile();
    if (!actor) return { success: false as const, error: "Please sign in to post in the discussion." };
    if (!data || typeof data.content !== "string" || typeof data.chapterSlug !== "string")
      return { success: false as const, error: "Invalid comment." };
    const content = data.content.trim();
    if (!content) return { success: false as const, error: "Comment cannot be empty." };
    if (content.length > 2000) return { success: false as const, error: "Comment cannot exceed 2,000 characters." };
    if (!Number.isSafeInteger(data.novelId) || data.novelId < 1 || !data.chapterSlug || data.chapterSlug.length > 300)
      return { success: false as const, error: "Chapter unavailable." };
    const [target] = await db.select({ chapterId: chapter.id, chapterSlug: chapter.slug, novelSlug: novel.slug })
      .from(chapter).innerJoin(novel, eq(novel.id, chapter.novelId))
      .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
      .where(and(eq(chapter.novelId, data.novelId), eq(chapter.slug, data.chapterSlug), isNotNull(chapter.publishedAt))).limit(1);
    if (!target) return { success: false as const, error: "Chapter unavailable." };
    if (data.parentId !== undefined && data.parentId !== null) {
      if (!Number.isSafeInteger(data.parentId) || data.parentId < 1) return { success: false as const, error: "Reply target unavailable." };
      const [parent] = await db.select({ id: commentTable.id }).from(commentTable)
        .where(and(eq(commentTable.id, data.parentId), eq(commentTable.chapterId, target.chapterId), eq(commentTable.isHidden, false))).limit(1);
      if (!parent) return { success: false as const, error: "Reply target unavailable." };
    }
    const [created] = await db.insert(commentTable).values({
      chapterId: target.chapterId, parentId: data.parentId ?? null, content,
      spoiler: data.spoiler === true, novelId: data.novelId, userId: actor.id,
    }).returning();
    const author = (await publicAuthors([actor.id])).get(actor.id)!;
    revalidatePath(`/novels/${target.novelSlug}/${target.chapterSlug}`);
    return { success: true as const, comment: {
      id: created.id, parentId: created.parentId, content: created.content, createdAt: created.createdAt,
      updatedAt: created.updatedAt, isHidden: created.isHidden, isEdited: created.isEdited,
      spoiler: created.spoiler, novelId: created.novelId, user: author, isOwner: true,
      reactions: emptyReactions(), myReaction: null,
    } satisfies CommentWithUser };
  } catch (error) {
    console.error("Error creating comment:", error);
    return { success: false as const, error: "Something went wrong. Please try again." };
  }
}

export async function getComments(novelId: number, chapterSlug: string): Promise<CommentWithUser[]> {
  try {
    if (!Number.isSafeInteger(novelId) || novelId < 1 || !chapterSlug) return [];
    const actor = await getCurrentProfile();
    const canModerate = actor ? await hasWorkspace(actor.id, "moderator") : false;
    const rows = await db.select({ row: commentTable, chapterSlug: chapter.slug, novelSlug: novel.slug })
      .from(commentTable).innerJoin(chapter, eq(chapter.id, commentTable.chapterId))
      .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
      .innerJoin(novel, eq(novel.id, chapter.novelId))
      .where(and(eq(chapter.novelId, novelId), eq(chapter.slug, chapterSlug), isNotNull(chapter.publishedAt),
        actor ? undefined : sql`${chapterRelease.publicAt} <= now()`,
        canModerate ? undefined : actor ? or(eq(commentTable.isHidden, false), eq(commentTable.userId, actor.id)) : eq(commentTable.isHidden, false)))
      .orderBy(desc(commentTable.createdAt)).limit(500);
    const visibleIds = new Set(rows.map(row => row.row.id));
    const visible = rows.filter(row => row.row.parentId === null || visibleIds.has(row.row.parentId));
    if (!visible.length) return [];
    const ids = visible.map(row => row.row.id);
    const userIds = visible.map(row => row.row.userId);
    const [reactions, authors] = await Promise.all([
      db.select({ commentId: commentReaction.commentId, profileId: commentReaction.profileId, kind: commentReaction.kind })
        .from(commentReaction).where(inArray(commentReaction.commentId, ids)),
      publicAuthors(userIds),
    ]);
    const aggregates = new Map<number, { counts: ReturnType<typeof emptyReactions>; mine: CommentWithUser["myReaction"] }>();
    for (const reaction of reactions) {
      const entry = aggregates.get(reaction.commentId) ?? { counts: emptyReactions(), mine: null };
      entry.counts[reaction.kind] += 1;
      if (reaction.profileId === actor?.id) entry.mine = reaction.kind;
      aggregates.set(reaction.commentId, entry);
    }
    return visible.map(({ row }) => {
      const aggregate = aggregates.get(row.id);
      return {
        id: row.id, parentId: row.parentId, content: row.content, createdAt: row.createdAt,
        updatedAt: row.updatedAt, isHidden: row.isHidden, isEdited: row.isEdited,
        spoiler: row.spoiler, novelId: row.novelId, user: authors.get(row.userId)!,
        isOwner: actor?.id === row.userId, reactions: aggregate?.counts ?? emptyReactions(),
        myReaction: aggregate?.mine ?? null,
      };
    });
  } catch (error) {
    console.error("Error fetching comments:", error);
    return [];
  }
}

export async function updateComment(data: { commentId: number; content: string; novelSlug: string; chapterSlug: string }) {
  try {
    const actor = await getCurrentProfile();
    if (!actor) return { success: false as const, error: "Please sign in to edit comments." };
    if (!data || typeof data.content !== "string" || !Number.isSafeInteger(data.commentId) || data.commentId < 1)
      return { success: false as const, error: "Invalid comment." };
    const content = data.content.trim();
    if (!content || content.length > 2000) return { success: false as const, error: "Comment must contain 1–2,000 characters." };
    const [target] = await db.select({ ownerId: commentTable.userId, novelSlug: novel.slug, chapterSlug: chapter.slug })
      .from(commentTable).innerJoin(chapter, eq(chapter.id, commentTable.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
      .where(eq(commentTable.id, data.commentId)).limit(1);
    if (!target || target.ownerId !== actor.id) return { success: false as const, error: "You can only edit your own comment." };
    await db.update(commentTable).set({ content, isEdited: true, updatedAt: new Date() }).where(eq(commentTable.id, data.commentId));
    revalidatePath(`/novels/${target.novelSlug}/${target.chapterSlug}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error updating comment:", error);
    return { success: false as const, error: "Something went wrong. Please try again." };
  }
}

export async function deleteComment(data: { commentId: number; novelSlug: string; chapterSlug: string }) {
  try {
    const actor = await getCurrentProfile();
    if (!actor) return { success: false as const, error: "Please sign in to delete comments." };
    if (!data || !Number.isSafeInteger(data.commentId) || data.commentId < 1)
      return { success: false as const, error: "Invalid comment." };
    const [target] = await db.select({ ownerId: commentTable.userId, novelSlug: novel.slug, chapterSlug: chapter.slug })
      .from(commentTable).innerJoin(chapter, eq(chapter.id, commentTable.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
      .where(eq(commentTable.id, data.commentId)).limit(1);
    if (!target || target.ownerId !== actor.id) return { success: false as const, error: "You can only delete your own comment." };
    await db.delete(commentTable).where(eq(commentTable.id, data.commentId));
    revalidatePath(`/novels/${target.novelSlug}/${target.chapterSlug}`);
    return { success: true as const };
  } catch (error) {
    console.error("Error deleting comment:", error);
    return { success: false as const, error: "Something went wrong. Please try again." };
  }
}

/** Backwards-compatible admin action; all moderation changes are logged. */
export async function toggleCommentVisibility(data: { commentId: number; novelSlug: string; chapterSlug: string }) {
  const actor = await getCurrentProfile();
  if (!actor || !(await hasWorkspace(actor.id, "moderator"))) return { success: false, error: "Moderator access required." };
  if (!data || !Number.isSafeInteger(data.commentId) || data.commentId < 1) return { success: false, error: "Invalid comment." };
  const [target] = await db.select({ isHidden: commentTable.isHidden, novelSlug: novel.slug, chapterSlug: chapter.slug })
    .from(commentTable).innerJoin(chapter, eq(chapter.id, commentTable.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(eq(commentTable.id, data.commentId)).limit(1);
  if (!target) return { success: false, error: "Comment not found." };
  const kind = target.isHidden ? "RESTORE" : "HIDE";
  await db.transaction(async tx => {
    await tx.update(commentTable).set({ isHidden: !target.isHidden, updatedAt: new Date() }).where(eq(commentTable.id, data.commentId));
    await tx.insert(moderationAction).values({ actorId: actor.id, target: "COMMENT", targetId: data.commentId, kind, reason: "Changed visibility from discussion tools." });
  });
  revalidatePath(`/novels/${target.novelSlug}/${target.chapterSlug}`);
  revalidatePath("/moderation");
  return { success: true, isHidden: !target.isHidden };
}
