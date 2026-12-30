import { redirect } from "next/navigation";
import { getWorkspaceProfile } from "@/lib/auth/server";
import { getAllCommentsAdmin } from "@/app/admin/comments/actions";
import { CommentTable } from "@/app/admin/comments/_components/comment-table";
import { openCommunityReports, recentModerationActions } from "@/lib/db/community";
import { ReportQueue } from "./report-queue";

export default async function ModerationPage() {
  const actor = await getWorkspaceProfile("moderator");
  if (!actor) redirect("/");
  const [comments, reports, actions] = await Promise.all([getAllCommentsAdmin(), openCommunityReports(), recentModerationActions()]);
  return <section className="my-8 space-y-5">
    <h1 className="text-3xl font-bold">Moderation</h1>
    <p className="text-muted-foreground">Review reports, discuss context, and record moderation decisions.</p>
    <div className="space-y-3"><h2 className="text-2xl font-bold">Open reports</h2><ReportQueue reports={reports} /></div>
    <div className="space-y-3"><h2 className="text-2xl font-bold">Moderation history</h2>
      {!actions.length ? <p className="text-sm text-muted-foreground">No moderation actions recorded.</p> :
        <ol className="space-y-2">{actions.map((item, index) => <li key={`${item.target}-${item.targetId}-${item.createdAt.toISOString()}-${index}`} className="rounded border bg-card p-3">
          <p className="font-semibold">{item.kind.replaceAll("_", " ")} · {item.target.toLowerCase()} #{item.targetId}</p>
          <p className="text-sm">{item.reason}</p>
          <time className="text-xs text-muted-foreground">{item.createdAt.toUTCString()}</time>
        </li>)}</ol>}
    </div>
    <h2 className="text-2xl font-bold">Recent discussion</h2>
    {comments.length ? <CommentTable comments={comments} canDelete={actor.role === "ADMIN"} />
      : <p>No comments yet.</p>}
  </section>;
}
