"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { CommentForm } from "./comment-form";
import { CommentList } from "./comment-list";
import { SignInPrompt } from "./sign-in-prompt";
import type { CommentWithUser } from "@/lib/actions/comments";

export function CommentSection({ novelId, novelSlug, chapterSlug, currentUser }: {
  novelId: number; novelSlug: string; chapterSlug: string; currentUser?: { id: string } | null;
}) {
  const headingId = useId();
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

  return <section aria-labelledby={headingId} className="bg-[#FBF8F3] dark:bg-[#111015]">
    <div className="mx-auto w-full max-w-[760px] px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={headingId} className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-[2.15rem]">
          Chapter discussion
        </h2>
        {!loading && <span className="text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">{comments.length} {comments.length === 1 ? "comment" : "comments"}</span>}
      </header>

      <div className="mt-6 flex flex-col gap-6">
        {loading ? <p role="status" className="rounded-[5px] border border-dashed border-[#D8D0C6] p-6 text-center text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">Loading discussion…</p> : <>
          {currentUser ? <div className="rounded-[5px] border border-[#E4DDD3] bg-white p-4 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-5">
            <CommentForm novelId={novelId} novelSlug={novelSlug} chapterSlug={chapterSlug} onSuccess={comment => setComments(current => [comment, ...current])} />
          </div> : <SignInPrompt />}
          <CommentList comments={comments} canModerate={canModerate} canInteract={!!currentUser} novelSlug={novelSlug} chapterSlug={chapterSlug}
            onCreated={comment => setComments(current => [...current, comment])} onRefresh={reload} />
        </>}
      </div>
    </div>
  </section>;
}
