"use server";

import { revalidatePath } from "next/cache";
import { eq, desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { publicAuthors } from "@/lib/public-profile";
import {
  comment as commentTable,
  novel as novelTable,
  moderationAction,
} from "@/lib/db/schema";
import { getAdminProfile, getWorkspaceProfile } from "@/lib/auth/server";
import type {
  AdminComment,
  ToggleVisibilityResult,
  DeleteCommentResult,
} from "./types";

/**
 * Get all comments for admin moderation, including hidden comments.
 */
export async function getAllCommentsAdmin(): Promise<AdminComment[]> {
  try {
    const admin = await getWorkspaceProfile("moderator");
    if (!admin) {
      return [];
    }

    const commentsWithData = await db
      .select({
        authorId: commentTable.userId,
        comment: {
          id: commentTable.id,
          content: commentTable.content,
          createdAt: commentTable.createdAt,
          isHidden: commentTable.isHidden,
          isEdited: commentTable.isEdited,
        },
        novel: {
          id: novelTable.id,
          slug: novelTable.slug,
          title: novelTable.title,
        },
      })
      .from(commentTable)
      .leftJoin(novelTable, eq(commentTable.novelId, novelTable.id))
      .orderBy(desc(commentTable.createdAt));

    const authors = await publicAuthors(commentsWithData.map(row => row.authorId));
    return commentsWithData.map(({ comment, authorId, novel }) => {
      const author = authors.get(authorId);
      return {
        ...comment,
        user: { displayName: author?.displayName ?? "Reader", avatarUrl: author?.avatarUrl ?? null },
        novel: novel ?? { id: 0, slug: "deleted-novel", title: "Deleted Novel" },
      };
    });
  } catch (error) {
    console.error("Error fetching admin comments:", error);
    return [];
  }
}

/**
 * Toggle visibility for an administrator or active moderator.
 */
export async function toggleCommentVisibilityAdmin(
  commentId: number
): Promise<ToggleVisibilityResult> {
  try {
    const admin = await getWorkspaceProfile("moderator");
    if (!admin) {
      return {
        success: false,
        error: "Moderator access required",
      };
    }

    const existingComment = await db
      .select()
      .from(commentTable)
      .where(eq(commentTable.id, commentId))
      .limit(1);

    if (existingComment.length === 0) {
      return {
        success: false,
        error: "Comment not found",
      };
    }

    const newHiddenState = !existingComment[0].isHidden;
    await db.transaction(async tx => {
      await tx.update(commentTable).set({ isHidden: newHiddenState, updatedAt: new Date() }).where(eq(commentTable.id, commentId));
      await tx.insert(moderationAction).values({
        actorId: admin.id, target: "COMMENT", targetId: commentId,
        kind: newHiddenState ? "HIDE" : "RESTORE", reason: "Changed visibility from comment management.",
      });
    });

    revalidatePath("/admin/comments");
    revalidatePath("/moderation");

    return {
      success: true,
      isHidden: newHiddenState,
    };
  } catch (error) {
    console.error("Error toggling comment visibility:", error);
    return {
      success: false,
      error: "Something went wrong. Please try again.",
    };
  }
}

/**
 * Delete a comment permanently (admin only).
 */
export async function deleteCommentAdmin(
  commentId: number
): Promise<DeleteCommentResult> {
  try {
    const admin = await getAdminProfile();
    if (!admin) {
      return {
        success: false,
        error: "Admin access required",
      };
    }

    const existingComment = await db
      .select({ id: commentTable.id })
      .from(commentTable)
      .where(eq(commentTable.id, commentId))
      .limit(1);

    if (existingComment.length === 0) {
      return {
        success: false,
        error: "Comment not found",
      };
    }

    await db.transaction(async tx => {
      await tx.insert(moderationAction).values({
        actorId: admin.id, target: "COMMENT", targetId: commentId,
        kind: "DELETE", reason: "Deleted from comment management.",
      });
      await tx.delete(commentTable).where(eq(commentTable.id, commentId));
    });
    revalidatePath("/admin/comments");
    revalidatePath("/moderation");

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
