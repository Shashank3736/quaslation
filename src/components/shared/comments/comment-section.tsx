"use client";

import { useState, useEffect } from "react";
import { CommentForm } from "./comment-form";
import { CommentList } from "./comment-list";
import { SignInPrompt } from "./sign-in-prompt";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Comment {
  id: number;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  isHidden: boolean;
  isEdited: boolean;
  novelId: number;
  userId: string;
  user: {
    id: string;
    username: string | null;
    firstName: string | null;
    lastName: string | null;
    imageUrl: string;
  };
}

interface CommentSectionProps {
  novelId: number;
  novelSlug: string;
  chapterSlug: string;
  currentUser?: { id: string } | null;
}

export function CommentSection({
  novelId,
  novelSlug,
  chapterSlug,
  currentUser,
}: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch comments and admin status on mount
  useEffect(() => {
    async function fetchData() {
      try {
        const response = await fetch(`/api/comments?novelId=${novelId}`);
        if (response.ok) {
          const data = await response.json();
          setComments(data.comments);
          setIsAdmin(data.isAdmin);
        }
      } catch (error) {
        console.error("Error fetching comments:", error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, [novelId]);

  const handleCommentSuccess = (newComment: Comment) => {
    setComments((prev) => [newComment, ...prev]);
  };

  const handleCommentUpdate = (
    action: "edit" | "delete" | "hide",
    commentId: number,
    updatedData?: Partial<Comment>
  ) => {
    setComments((prev) => {
      if (action === "delete") {
        return prev.filter((c) => c.id !== commentId);
      }
      return prev.map((c) =>
        c.id === commentId ? { ...c, ...updatedData } : c
      );
    });
  };

  return (
    <section className="mt-8 sm:mt-12">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-xl sm:text-2xl">Comments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {isLoading ? (
            <div
              className="text-center py-4 text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              Loading comments...
            </div>
          ) : (
            <>
              {currentUser ? (
                <CommentForm
                  novelId={novelId}
                  novelSlug={novelSlug}
                  chapterSlug={chapterSlug}
                  onSuccess={handleCommentSuccess}
                />
              ) : (
                <SignInPrompt />
              )}

              {comments.length > 0 && (
                <div className="border-t border-border pt-6">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">
                    {comments.length}{" "}
                    {comments.length === 1 ? "Comment" : "Comments"}
                  </h3>
                  <CommentList
                    comments={comments}
                    currentUserId={currentUser?.id}
                    isAdmin={isAdmin}
                    novelSlug={novelSlug}
                    chapterSlug={chapterSlug}
                    onUpdate={handleCommentUpdate}
                  />
                </div>
              )}

              {comments.length === 0 && (
                <CommentList
                  comments={comments}
                  currentUserId={currentUser?.id}
                  isAdmin={isAdmin}
                  novelSlug={novelSlug}
                  chapterSlug={chapterSlug}
                  onUpdate={handleCommentUpdate}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
