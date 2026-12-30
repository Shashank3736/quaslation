"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CommentForm } from "./comment-form";
import { CommentList } from "./comment-list";
import { SignInPrompt } from "./sign-in-prompt";
import type { CommentWithUser } from "@/lib/actions/comments";

export function CommentSection({ novelId, novelSlug, chapterSlug, currentUser }: {
  novelId: number; novelSlug: string; chapterSlug: string; currentUser?: { id: string } | null;
}) {
  const [comments, setComments] = useState<CommentWithUser[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      const response = await fetch(`/api/comments?novelId=${novelId}&chapter=${encodeURIComponent(chapterSlug)}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setComments(data.comments);
      setCanModerate(data.canModerate);
    } catch (error) {
      console.error("Error fetching comments:", error);
    } finally { setLoading(false); }
  }, [novelId, chapterSlug]);
  useEffect(() => {
    let current = true;
    fetch(`/api/comments?novelId=${novelId}&chapter=${encodeURIComponent(chapterSlug)}`, { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(data => {
        if (!current || !data) return;
        setComments(data.comments);
        setCanModerate(data.canModerate);
      })
      .catch(error => console.error("Error fetching comments:", error))
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [novelId, chapterSlug]);

  return <section className="mt-8 sm:mt-12">
    <Card><CardHeader className="pb-4"><CardTitle className="text-xl sm:text-2xl">Chapter discussion</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        {loading ? <p role="status" className="py-4 text-center text-muted-foreground">Loading discussion…</p> : <>
          {currentUser ? <CommentForm novelId={novelId} novelSlug={novelSlug} chapterSlug={chapterSlug} onSuccess={comment => setComments(current => [comment, ...current])} /> : <SignInPrompt />}
          <div className="border-t pt-5">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{comments.length} {comments.length === 1 ? "comment" : "comments"}</h3>
            <CommentList comments={comments} canModerate={canModerate} canInteract={!!currentUser} novelSlug={novelSlug} chapterSlug={chapterSlug}
              onCreated={comment => setComments(current => [...current, comment])} onRefresh={reload} />
          </div>
        </>}
      </CardContent>
    </Card>
  </section>;
}
