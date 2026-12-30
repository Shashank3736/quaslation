"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
  return <form onSubmit={submit} className="space-y-2" aria-label={parentId === null ? "Post a comment" : "Reply to comment"}>
    <Textarea value={content} onChange={event => setContent(event.target.value)} maxLength={2000}
      placeholder={parentId === null ? "Share your thoughts about this chapter…" : "Write a reply…"}
      disabled={pending} className={parentId === null ? "min-h-24" : "min-h-16"} />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} disabled={pending} /> Mark as spoiler
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground">{content.length} / 2,000</span>
        <Button size="sm" type="submit" disabled={pending || !content.trim()}>{pending ? "Posting…" : parentId === null ? "Post comment" : "Reply"}</Button>
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>;
}
