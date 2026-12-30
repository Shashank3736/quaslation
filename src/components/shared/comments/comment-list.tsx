"use client";

import { CommentItem } from "./comment-item";
import type { CommentWithUser } from "@/lib/actions/comments";

export function CommentList({ comments, canModerate, canInteract, novelSlug, chapterSlug, onCreated, onRefresh }: {
  comments: CommentWithUser[]; canModerate: boolean; canInteract: boolean; novelSlug: string; chapterSlug: string;
  onCreated: (comment: CommentWithUser) => void; onRefresh: () => void;
}) {
  if (!comments.length) return <p className="py-6 text-center text-sm text-muted-foreground">No comments yet. Be the first to share your thoughts.</p>;
  function Node({ comment, depth }: { comment: CommentWithUser; depth: number }) {
    const children = comments.filter(row => row.parentId === comment.id);
    return <div className={depth ? "ml-4 border-l-2 pl-3 sm:ml-8 sm:pl-4" : ""}>
      <CommentItem comment={comment} canModerate={canModerate} canInteract={canInteract} novelSlug={novelSlug} chapterSlug={chapterSlug}
        onCreated={onCreated} onRefresh={onRefresh} />
      {children.length > 0 && <div className="mt-3 space-y-3">{children.map(child => <Node key={child.id} comment={child} depth={depth + 1} />)}</div>}
    </div>;
  }
  const roots = comments.filter(row => row.parentId === null || !comments.some(parent => parent.id === row.parentId));
  return <div className="space-y-4">{roots.map(comment => <Node key={comment.id} comment={comment} depth={0} />)}</div>;
}
