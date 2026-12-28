import { redirect } from "next/navigation";
import H1 from "@/components/typography/h1";
import { Separator } from "@/components/ui/separator";
import { getCurrentUser } from "@/lib/auth/server";
import { getAllCommentsAdmin } from "./actions";
import { CommentTable } from "./_components/comment-table";

export default async function AdminCommentsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth/sign-in?next=/admin/comments");
  }

  const comments = await getAllCommentsAdmin();

  return (
    <div className="m-8">
      <H1 className="text-gradient-indigo-violet">Comment Management</H1>
      <Separator className="my-4" />

      {comments.length === 0 ? (
        <div className="glass border border-white/15 p-8 rounded-lg text-center">
          <p className="text-muted-foreground">No comments found.</p>
        </div>
      ) : (
        <CommentTable comments={comments} />
      )}
    </div>
  );
}
