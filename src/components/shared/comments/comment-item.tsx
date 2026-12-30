"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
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
  async function edit() {
    setPending(true); setError("");
    const result = await updateComment({ commentId: comment.id, content, novelSlug, chapterSlug });
    setPending(false);
    if (!result.success) setError(result.error);
    else { setEditing(false); onRefresh(); }
  }
  async function remove() {
    if (!window.confirm("Delete this comment and its replies?")) return;
    setPending(true);
    const result = await deleteComment({ commentId: comment.id, novelSlug, chapterSlug });
    setPending(false);
    if (!result.success) setError(result.error);
    else onRefresh();
  }
  return <Card className={`space-y-3 p-4 ${comment.isHidden ? "border-destructive/60 opacity-75" : ""}`}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {comment.user.profileUrl ? <Link href={comment.user.profileUrl} className="font-semibold underline">{comment.user.displayName}</Link> : <span className="font-semibold">{comment.user.displayName}</span>}
        <time className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}</time>
        {comment.isEdited && <Badge variant="secondary">Edited</Badge>}
        {comment.isHidden && <Badge variant="destructive">Hidden · moderator view</Badge>}
      </div>
    </header>
    {editing ? <div className="space-y-2">
      <Textarea value={content} onChange={event => setContent(event.target.value)} maxLength={2000} disabled={pending} />
      <div className="flex gap-2"><Button size="sm" onClick={edit} disabled={pending || !content.trim()}>Save edit</Button>
        <Button size="sm" variant="outline" onClick={() => { setEditing(false); setContent(comment.content); }}>Cancel</Button></div>
    </div> : comment.spoiler ? <details className="rounded border border-amber-500/40 p-3">
      <summary className="cursor-pointer font-semibold">Spoiler · reveal comment</summary>
      <p className="mt-2 whitespace-pre-wrap break-words">{comment.content}</p>
    </details> : <p className="whitespace-pre-wrap break-words">{comment.content}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <footer className="flex flex-wrap items-center gap-1 border-t pt-2">
      {canInteract && !comment.isHidden && reactions.map(([kind, glyph]) => <Button key={kind} size="sm" variant={comment.myReaction === kind ? "secondary" : "ghost"}
        aria-label={`${kind.toLowerCase()} reaction · ${comment.reactions[kind]}`} aria-pressed={comment.myReaction === kind}
        disabled={pending} onClick={async () => { const result = await reactToComment({ commentId: comment.id, kind }); if (result.success) onRefresh(); else setError(result.error); }}>
        {glyph} <span className="ml-1">{comment.reactions[kind] || ""}</span>
      </Button>)}
      {comment.isOwner && <>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
        <Button size="sm" variant="ghost" onClick={remove} disabled={pending}>Delete</Button>
      </>}
      {canInteract && !comment.isOwner && !canModerate && <CommunityReportButton target="COMMENT" targetId={comment.id} />}
      {canModerate && <Button size="sm" variant="outline" disabled={pending} onClick={async () => {
        const result = await toggleCommentVisibility({ commentId: comment.id, novelSlug, chapterSlug });
        if (result.success) onRefresh(); else setError(result.error ?? "Moderation failed.");
      }}>{comment.isHidden ? "Restore" : "Hide"}</Button>}
      {canInteract && !comment.isHidden && <Button size="sm" variant="ghost" onClick={() => setReplying(open => !open)}>{replying ? "Cancel reply" : "Reply"}</Button>}
    </footer>
    {replying && <CommentForm novelId={comment.novelId} novelSlug={novelSlug} chapterSlug={chapterSlug} parentId={comment.id} onSuccess={created => { onCreated(created); setReplying(false); }} />}
  </Card>;
}
