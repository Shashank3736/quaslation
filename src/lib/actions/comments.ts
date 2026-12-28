"use server";

import { revalidatePath } from "next/cache";
import { eq, desc, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { comment as commentTable, profile as profileTable } from "@/lib/db/schema";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth/server";

export interface CommentUser {
  id: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string;
}

export interface CommentWithUser {
  id: number;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  isHidden: boolean;
  isEdited: boolean;
  novelId: number;
  userId: string;
  user: CommentUser;
}

function toCommentUser(
  userId: string,
  profile?: {
    username: string | null;
    firstName: string | null;
    lastName: string | null;
    imageUrl: string | null;
  } | null
): CommentUser {
  return {
    id: userId,
    username: profile?.username ?? null,
    firstName: profile?.firstName ?? null,
    lastName: profile?.lastName ?? null,
    imageUrl: profile?.imageUrl || "/icon.jpg",
  };
}

/**
 * Create a new comment. The profile row is normally provisioned by the
 * auth.users trigger; the insert here makes the action resilient if the
 * trigger has not run yet.
 */
export async function createComment(data: {
  content: string;
  novelId: number;
  chapterSlug: string;
  novelSlug: string;
}) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        error: "Please sign in to post comments",
      };
    }

    const trimmedContent = data.content.trim();
    if (!trimmedContent) {
      return {
        success: false,
        error: "Comment cannot be empty",
      };
    }

    if (trimmedContent.length > 2000) {
      return {
        success: false,
        error: "Comment cannot exceed 2000 characters",
      };
    }

    const metadata = user.user_metadata ?? {};
    const metadataUsername =
      typeof metadata.username === "string" && metadata.username.trim()
        ? metadata.username.trim()
        : null;

    const insertedProfiles = await db
      .insert(profileTable)
      .values({
        id: user.id,
        email: user.email ?? null,
        username: metadataUsername ?? user.email?.split("@")[0] ?? null,
        firstName:
          typeof metadata.first_name === "string" ? metadata.first_name : null,
        lastName:
          typeof metadata.last_name === "string" ? metadata.last_name : null,
        imageUrl:
          typeof metadata.avatar_url === "string" ? metadata.avatar_url : null,
      })
      .onConflictDoNothing()
      .returning();

    let currentProfile = insertedProfiles[0];
    if (!currentProfile) {
      const existing = await db
        .select()
        .from(profileTable)
        .where(eq(profileTable.id, user.id))
        .limit(1);
      currentProfile = existing[0];
    }

    const newComment = await db
      .insert(commentTable)
      .values({
        content: trimmedContent,
        novelId: data.novelId,
        userId: user.id,
        isHidden: false,
        isEdited: false,
      })
      .returning();

    revalidatePath(`/novels/${data.novelSlug}/${data.chapterSlug}`);

    return {
      success: true,
      comment: {
        ...newComment[0],
        user: toCommentUser(user.id, currentProfile),
      },
    };
  } catch (error) {
    console.error("Error creating comment:", error);
    return {
      success: false,
      error: "Something went wrong. Please try again.",
    };
  }
}

/**
 * Get comments for a novel with profile data joined in the same query.
 * Filters out hidden comments for non-admin users.
 */
export async function getComments(novelId: number): Promise<CommentWithUser[]> {
  try {
    const currentProfile = await getCurrentProfile();
    const isAdmin = currentProfile?.role === "ADMIN";

    const commentsWithUsers = await db
      .select({
        comment: commentTable,
        profile: profileTable,
      })
      .from(commentTable)
      .leftJoin(profileTable, eq(commentTable.userId, profileTable.id))
      .where(
        isAdmin
          ? eq(commentTable.novelId, novelId)
          : and(
              eq(commentTable.novelId, novelId),
              eq(commentTable.isHidden, false)
            )
      )
      .orderBy(desc(commentTable.createdAt));

    return commentsWithUsers.map((row) => ({
      ...row.comment,
      user: toCommentUser(row.comment.userId, row.profile),
    }));
  } catch (error) {
    console.error("Error fetching comments:", error);
    return [];
  }
}

/**
 * Update a comment with ownership validation.
 */
export async function updateComment(data: {
  commentId: number;
  content: string;
  novelSlug: string;
  chapterSlug: string;
}) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        error: "Please sign in to edit comments",
      };
    }

    const trimmedContent = data.content.trim();
    if (!trimmedContent) {
      return {
        success: false,
        error: "Comment cannot be empty",
      };
    }

    if (trimmedContent.length > 2000) {
      return {
        success: false,
        error: "Comment cannot exceed 2000 characters",
      };
    }

    const existingComment = await db
      .select()
      .from(commentTable)
      .where(eq(commentTable.id, data.commentId))
      .limit(1);

    if (existingComment.length === 0) {
      return {
        success: false,
        error: "Comment not found",
      };
    }

    if (existingComment[0].userId !== user.id) {
      return {
        success: false,
        error: "You don't have permission to edit this comment",
      };
    }

    await db
      .update(commentTable)
      .set({
        content: trimmedContent,
        isEdited: true,
        updatedAt: new Date(),
      })
      .where(eq(commentTable.id, data.commentId));

    revalidatePath(`/novels/${data.novelSlug}/${data.chapterSlug}`);

    return {
      success: true,
    };
  } catch (error) {
    console.error("Error updating comment:", error);
    return {
      success: false,
      error: "Something went wrong. Please try again.",
    };
  }
}

/**
 * Delete a comment with ownership validation.
 */
export async function deleteComment(data: {
  commentId: number;
  novelSlug: string;
  chapterSlug: string;
}) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return {
        success: false,
        error: "Please sign in to delete comments",
      };
    }

    const existingComment = await db
      .select()
      .from(commentTable)
      .where(eq(commentTable.id, data.commentId))
      .limit(1);

    if (existingComment.length === 0) {
      return {
        success: false,
        error: "Comment not found",
      };
    }

    if (existingComment[0].userId !== user.id) {
      return {
        success: false,
        error: "You don't have permission to delete this comment",
      };
    }

    await db
      .delete(commentTable)
      .where(eq(commentTable.id, data.commentId));

    revalidatePath(`/novels/${data.novelSlug}/${data.chapterSlug}`);

    return {
      success: true,
    };
  } catch (error) {
    console.error("Error deleting comment:", error);
    return {
      success: false,
      error: "Something went wrong. Please try again.",
    };
  }
}

/**
 * Toggle comment visibility (admin only).
 */
export async function toggleCommentVisibility(data: {
  commentId: number;
  novelSlug: string;
  chapterSlug: string;
}) {
  try {
    const currentProfile = await getCurrentProfile();

    if (!currentProfile) {
      return {
        success: false,
        error: "Please sign in to moderate comments",
      };
    }

    if (currentProfile.role !== "ADMIN") {
      return {
        success: false,
        error: "You don't have permission to moderate comments",
      };
    }

    const existingComment = await db
      .select()
      .from(commentTable)
      .where(eq(commentTable.id, data.commentId))
      .limit(1);

    if (existingComment.length === 0) {
      return {
        success: false,
        error: "Comment not found",
      };
    }

    const nextHiddenState = !existingComment[0].isHidden;

    await db
      .update(commentTable)
      .set({
        isHidden: nextHiddenState,
        updatedAt: new Date(),
      })
      .where(eq(commentTable.id, data.commentId));

    revalidatePath(`/novels/${data.novelSlug}/${data.chapterSlug}`);

    return {
      success: true,
      isHidden: nextHiddenState,
    };
  } catch (error) {
    console.error("Error toggling comment visibility:", error);
    return {
      success: false,
      error: "Something went wrong. Please try again.",
    };
  }
}
