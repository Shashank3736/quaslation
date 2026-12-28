import { NextRequest, NextResponse } from "next/server";
import { desc, and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comment as commentTable, profile as profileTable } from "@/lib/db/schema";
import { getCurrentProfile } from "@/lib/auth/server";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const novelIdParam = searchParams.get("novelId");
    const novelId = novelIdParam ? Number.parseInt(novelIdParam, 10) : NaN;

    if (!novelIdParam || Number.isNaN(novelId)) {
      return NextResponse.json(
        { error: "novelId is required" },
        { status: 400 }
      );
    }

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

    const enrichedComments = commentsWithUsers.map((row) => ({
      ...row.comment,
      user: {
        id: row.comment.userId,
        username: row.profile?.username ?? null,
        firstName: row.profile?.firstName ?? null,
        lastName: row.profile?.lastName ?? null,
        imageUrl: row.profile?.imageUrl || "/icon.jpg",
      },
    }));

    return NextResponse.json({
      comments: enrichedComments,
      isAdmin,
    });
  } catch (error) {
    console.error("Error fetching comments:", error);
    return NextResponse.json(
      { error: "Failed to fetch comments" },
      { status: 500 }
    );
  }
}
