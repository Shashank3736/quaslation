"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createComment, type CommentWithUser } from "@/lib/actions/comments";

export function CommentForm({ novelId, novelSlug, chapterSlug, parentId = null, onSuccess }: {
  novelId: number; novelSlug: string; chapterSlug: string; parentId?: number | null;
  onSuccess?: (comment: CommentWithUser) => void;
}) {
  const [content, setContent] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const result = await createComment({ content, novelId, novelSlug, chapterSlug, parentId, spoiler });
      if (!result.success) { setError(result.error); return; }
      setContent(""); setSpoiler(false); onSuccess?.(result.comment);
    } catch { setError("Something went wrong. Please try again."); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="flex flex-col gap-3" aria-label={parentId === null ? "Post a comment" : "Reply to comment"}>
    <textarea value={content} onChange={event => setContent(event.target.value)} maxLength={2000}
      placeholder={parentId === null ? "Share your thoughts about this chapter…" : "Write a reply…"}
      disabled={pending}
      className={`w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1D1A24] outline-none transition-colors placeholder:text-[#8A8392] focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:placeholder:text-[#8F899B] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25 ${parentId === null ? "min-h-28" : "min-h-20"}`} />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs text-[#746D7D] dark:text-[#A8A3B5]">
        <input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} disabled={pending} className="accent-[#3F52CE] dark:accent-[#93A5FF]" /> Mark as spoiler
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">{content.length} / 2,000</span>
        <Button size="sm" variant="editorial" type="submit" disabled={pending || !content.trim()}>{pending ? "Posting…" : parentId === null ? "Post comment" : "Reply"}</Button>
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-[#B24A3B] dark:text-[#FFB4A9]">{error}</p>}
  </form>;
}
