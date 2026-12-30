"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { CommunityReportButton } from "@/components/shared/community-report-button";
import { CommentForm } from "./comment-form";
import { deleteComment, toggleCommentVisibility, updateComment, type CommentWithUser } from "@/lib/actions/comments";
import { reactToComment } from "@/lib/actions/community";

const reactions = [
  ["LIKE", "👍"], ["LOVE", "❤️"], ["LAUGH", "😂"], ["WOW", "✨"],
] as const;

export function CommentItem({ comment, canModerate, canInteract, novelSlug, chapterSlug, onCreated, onRefresh }: {
  comment: CommentWithUser; canModerate: boolean; canInteract: boolean; novelSlug: string; chapterSlug: string;
  onCreated: (comment: CommentWithUser) => void; onRefresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [content, setContent] = useState(comment.content);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const fieldClass = "w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1D1A24] outline-none transition-colors focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25";
  async function edit() {
    setPending(true); setError("");
    const result = await updateComment({ commentId: comment.id, content, novelSlug, chapterSlug });
    setPending(false);
    if (!result.success) setError(result.error);
    else { setEditing(false); onRefresh(); }
  }
  async function remove() {
    if (!window.confirm("Delete this comment and its replies?")) return;
    setPending(true); setError("");
    const result = await deleteComment({ commentId: comment.id, novelSlug, chapterSlug });
    setPending(false);
    if (!result.success) setError(result.error);
    else onRefresh();
  }
  return <article className={`flex flex-col gap-3 rounded-[5px] border bg-white p-4 dark:bg-[#1B1A22] sm:p-5 ${comment.isHidden ? "border-[#D9A3A3] opacity-80 dark:border-[#6B3B44]" : "border-[#E4DDD3] dark:border-[#302E3A]"}`}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {comment.user.profileUrl ? <Link href={comment.user.profileUrl} className="rounded-[2px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]">{comment.user.displayName}</Link> : <span className="font-semibold">{comment.user.displayName}</span>}
        <time className="text-xs text-[#746D7D] dark:text-[#A8A3B5]" dateTime={new Date(comment.createdAt).toISOString()}>{formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}</time>
        {comment.isEdited && <span className="rounded-full border border-[#E4DDD3] px-2 py-0.5 text-[10px] font-medium text-[#655F6D] dark:border-[#3A3845] dark:text-[#AAA5B7]">Edited</span>}
        {comment.isHidden && <span className="rounded-full bg-[#FDE8E8] px-2 py-0.5 text-[10px] font-semibold text-[#9B3B3B] dark:bg-[#3A2024] dark:text-[#FFB4AB]">Hidden · moderator view</span>}
      </div>
    </header>
    {editing ? <div className="flex flex-col gap-2">
      <textarea value={content} onChange={event => setContent(event.target.value)} maxLength={2000} disabled={pending} className={`min-h-24 ${fieldClass}`} aria-label="Edit comment" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="editorial" onClick={edit} disabled={pending || !content.trim()}>Save edit</Button>
        <Button size="sm" variant="editorialGhost" onClick={() => { setEditing(false); setContent(comment.content); }}>Cancel</Button>
      </div>
    </div> : comment.spoiler ? <details className="rounded-[4px] border border-[#D8B46A]/50 bg-[#FFF8E8]/60 p-3 dark:border-[#7A6132] dark:bg-[#2A2318]/60">
      <summary className="cursor-pointer text-sm font-semibold">Spoiler · reveal comment</summary>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{comment.content}</p>
    </details> : <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#3F3A47] dark:text-[#D6D1DF]">{comment.content}</p>}
    {error && <p role="alert" className="text-sm text-[#B24A3B] dark:text-[#FFB4A9]">{error}</p>}
    <footer className="flex flex-wrap items-center gap-1 border-t border-[#EEE8DF] pt-2 dark:border-[#2C2A35]">
      {canInteract && !comment.isHidden && reactions.map(([kind, glyph]) => <Button key={kind} size="sm" variant={comment.myReaction === kind ? "editorialOutline" : "editorialGhost"}
        aria-label={`${kind.toLowerCase()} reaction · ${comment.reactions[kind]}`} aria-pressed={comment.myReaction === kind}
        disabled={pending} onClick={async () => { const result = await reactToComment({ commentId: comment.id, kind }); if (result.success) onRefresh(); else setError(result.error); }}>
        {glyph} <span className="ml-1 tabular-nums">{comment.reactions[kind] || ""}</span>
      </Button>)}
      {comment.isOwner && <>
        <Button size="sm" variant="editorialGhost" onClick={() => setEditing(true)}>Edit</Button>
        <Button size="sm" variant="editorialGhost" onClick={remove} disabled={pending}>Delete</Button>
      </>}
      {canInteract && !comment.isOwner && !canModerate && <CommunityReportButton target="COMMENT" targetId={comment.id} />}
      {canModerate && <Button size="sm" variant="editorialOutline" disabled={pending} onClick={async () => {
        const result = await toggleCommentVisibility({ commentId: comment.id, novelSlug, chapterSlug });
        if (result.success) onRefresh(); else setError(result.error ?? "Moderation failed.");
      }}>{comment.isHidden ? "Restore" : "Hide"}</Button>}
      {canInteract && !comment.isHidden && <Button size="sm" variant="editorialGhost" onClick={() => setReplying(open => !open)}>{replying ? "Cancel reply" : "Reply"}</Button>}
    </footer>
    {replying && <div className="border-t border-[#EEE8DF] pt-4 dark:border-[#2C2A35]"><CommentForm novelId={comment.novelId} novelSlug={novelSlug} chapterSlug={chapterSlug} parentId={comment.id} onSuccess={created => { onCreated(created); setReplying(false); }} /></div>}
  </article>;
}
