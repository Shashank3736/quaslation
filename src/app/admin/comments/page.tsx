import { redirect } from "next/navigation";
import { getAdminProfile } from "@/lib/auth/server";
import { getAllCommentsAdmin } from "./actions";
import { CommentTable } from "./_components/comment-table";

export default async function AdminCommentsPage() {
  const admin = await getAdminProfile();

  if (!admin) {
    redirect("/");
  }

  const comments = await getAllCommentsAdmin();

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[#E7E0D6] pb-5 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Comment management</h1>
      </div>
      {comments.length === 0 ? (
        <div className="rounded-[5px] border border-dashed border-[#D8D0C6] p-8 text-center text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">
          No comments found.
        </div>
      ) : (
        <CommentTable canDelete comments={comments} />
      )}
    </div>
  );
}
