"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { moderateCommunityContent, resolveCommunityReport } from "@/lib/actions/community";
import type { OpenCommunityReport } from "@/lib/db/community";

export function RestoreReview({ id, hidden, ratingRemoved }: { id: number; hidden: boolean; ratingRemoved: boolean }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function restore(kind: "RESTORE" | "RESTORE_RATING") {
    startTransition(async () => {
      const result = await moderateCommunityContent({
        target: "REVIEW", targetId: id, kind, reason: "Reconsidered in the moderated reviews list.",
      });
      setError(result.success ? "" : result.error);
    });
  }
  return <div className="flex flex-wrap items-center gap-2">
    {hidden && <Button size="sm" variant="outline" disabled={pending} onClick={() => restore("RESTORE")}>Restore review</Button>}
    {ratingRemoved && <Button size="sm" variant="outline" disabled={pending} onClick={() => restore("RESTORE_RATING")}>Restore rating</Button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function ReportQueue({ reports }: { reports: OpenCommunityReport[] }) {
  const [reason, setReason] = useState("Reviewed by moderator.");
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  async function run(report: OpenCommunityReport, action: "HIDE" | "RESTORE" | "REMOVE_RATING" | "RESTORE_RATING" | "RESOLVED" | "DISMISSED") {
    startTransition(async () => {
      const result = action === "RESOLVED" || action === "DISMISSED"
        ? await resolveCommunityReport({ reportId: report.id, state: action, reason })
        : await moderateCommunityContent({ target: report.target, targetId: report.targetId, kind: action, reportId: report.id, reason });
      setStatus(result.success ? "Report updated." : result.error);
      if (result.success) router.refresh();
    });
  }
  if (!reports.length) return <p className="rounded-[5px] border border-dashed border-[#D8D0C6] p-5 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">No open reports.</p>;
  return <div className="flex flex-col gap-4">
    <label className="block max-w-xl text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Moderation reason
      <input className="mt-1.5 h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 text-sm font-normal text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25" value={reason} maxLength={1000}
        onChange={event => setReason(event.target.value)} />
    </label>
    {status && <p role="status" className="text-sm text-[#655F6D] dark:text-[#AAA5B7]">{status}</p>}
    {reports.map(report => <Card key={report.id} className="flex flex-col gap-3 p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{report.target === "COMMENT" ? "Chapter discussion" : "Novel review"} · {report.reason.toLowerCase()} · {report.novelTitle ?? "Content removed"}</p>
        {report.url && <Link className="rounded-[2px] text-sm font-semibold text-[#3F52CE] underline-offset-4 hover:underline dark:text-[#9FB0FF]" href={report.url}>Open context</Link>}
      </header>
      {report.details && <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Reporter note: {report.details}</p>}
      {report.content && <blockquote className="whitespace-pre-wrap border-l-2 border-[#DDD5CA] pl-3 text-sm leading-6 dark:border-[#3A3845]">{report.content}</blockquote>}
      {report.target === "REVIEW" && report.url && report.rating === null && <p className="text-sm">This review is now private.</p>}
      {report.rating !== null && <p className="text-sm">Rating: {report.rating} / 5{report.ratingRemoved && " (removed)"}</p>}
      {report.hidden && <p className="text-xs font-semibold text-[#8A5A17] dark:text-[#F3C77B]">Already hidden</p>}
      <div className="flex flex-wrap gap-2">
        {!report.hidden && <Button size="sm" disabled={pending} onClick={() => run(report, "HIDE")}>{report.target === "COMMENT" ? "Hide comment" : "Hide review"}</Button>}
        {report.hidden && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(report, "RESTORE")}>Restore</Button>}
        {report.target === "REVIEW" && report.rating !== null && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(report, report.ratingRemoved ? "RESTORE_RATING" : "REMOVE_RATING")}>
            {report.ratingRemoved ? "Restore rating" : "Remove rating"}
          </Button>
        )}
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(report, "DISMISSED")}>Dismiss</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(report, "RESOLVED")}>Resolve without change</Button>
      </div>
    </Card>)}
  </div>;
}
