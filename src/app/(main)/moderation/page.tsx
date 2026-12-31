import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspaceProfile } from "@/lib/auth/server";
import { getAllCommentsAdmin } from "@/app/admin/comments/actions";
import { CommentTable } from "@/app/admin/comments/_components/comment-table";
import { moderatedReviews, openCommunityReports, recentModerationActions } from "@/lib/db/community";
import { ReportQueue, RestoreReview } from "./report-queue";

export default async function ModerationPage({ searchParams }: { searchParams: Promise<{ beforeReview?: string }> }) {
  const actor = await getWorkspaceProfile("moderator");
  if (!actor) redirect("/");
  const cursor = Number((await searchParams).beforeReview);
  const before = Number.isInteger(cursor) && cursor > 0 && cursor <= 2147483647 ? cursor : undefined;
  const [comments, reports, actions, reviews] = await Promise.all([
    getAllCommentsAdmin(), openCommunityReports(), recentModerationActions(), moderatedReviews(before),
  ]);
  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Team workspace</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.4rem] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[3rem]">Moderation</h1>
        <p className="mt-3 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base">Review reports, discuss context, and record moderation decisions.</p>
      </div>

      <section className="mt-10">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Open reports</h2>
        <div className="mt-4"><ReportQueue reports={reports} /></div>
      </section>

      <section id="moderated-reviews" aria-labelledby="moderated-heading" className="mt-10 scroll-mt-24">
        <h2 id="moderated-heading" className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Hidden reviews and removed ratings</h2>
        <div className="mt-4 flex flex-col gap-3">
          {!reviews.items.length && <p className="text-sm">No moderated reviews on this page.</p>}
          {reviews.items.map(item => (
            <article key={item.id} className="rounded-[5px] border border-[#E4DDD3] bg-white p-4 text-sm dark:border-[#302E3A] dark:bg-[#1B1A22]">
              <h3 className="font-semibold">{item.title} · Review #{item.id}</h3>
              {item.content && <blockquote className="mt-2 whitespace-pre-wrap">{item.content}</blockquote>}
              <p className="my-2">{item.rating === null ? "Private review" : `Rating: ${item.rating} / 5`}
                {item.hidden && " · Review hidden"}{item.ratingRemoved && " · Rating removed"}</p>
              <RestoreReview id={item.id} hidden={item.hidden} ratingRemoved={item.ratingRemoved} />
            </article>
          ))}
          <div className="flex gap-4 text-sm underline">
            {before && <Link href="/moderation#moderated-reviews">First page</Link>}
            {reviews.next && <Link href={`/moderation?beforeReview=${reviews.next}#moderated-reviews`}>Older reviews</Link>}
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Moderation history</h2>
        {!actions.length ? <div className="mt-4 rounded-[5px] border border-dashed border-[#D8D0C6] p-6 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">No moderation actions recorded.</div> :
          <ol className="mt-4 flex flex-col gap-3">{actions.map((item, index) => <li key={`${item.target}-${item.targetId}-${item.createdAt.toISOString()}-${index}`} className="rounded-[5px] border border-[#E4DDD3] bg-white p-4 dark:border-[#302E3A] dark:bg-[#1B1A22]">
            <p className="text-sm font-semibold">{item.kind.replaceAll("_", " ")} · {item.target.toLowerCase()} #{item.targetId}</p>
            <p className="mt-1 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{item.reason}</p>
            <time className="mt-2 block text-xs text-[#746D7D] dark:text-[#A8A3B5]">{item.createdAt.toUTCString()}</time>
          </li>)}</ol>}
      </section>

      <section className="mt-10">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Recent discussion</h2>
        <div className="mt-4">
          {comments.length ? <CommentTable comments={comments} canDelete={actor.role === "ADMIN"} /> : <p className="text-sm text-[#655F6D] dark:text-[#AAA5B7]">No comments yet.</p>}
        </div>
      </section>
    </div>
  );
}
