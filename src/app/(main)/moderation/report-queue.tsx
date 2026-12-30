"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { moderateCommunityContent, resolveCommunityReport } from "@/lib/actions/community";
import type { OpenCommunityReport } from "@/lib/db/community";

export function ReportQueue({ reports }: { reports: OpenCommunityReport[] }) {
  const [reason, setReason] = useState("Reviewed by moderator.");
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  async function run(report: OpenCommunityReport, action: "HIDE" | "RESTORE" | "REMOVE_RATING" | "RESOLVED" | "DISMISSED") {
    startTransition(async () => {
      const result = action === "RESOLVED" || action === "DISMISSED"
        ? await resolveCommunityReport({ reportId: report.id, state: action, reason })
        : await moderateCommunityContent({ target: report.target, targetId: report.targetId, kind: action, reportId: report.id, reason });
      setStatus(result.success ? "Report updated." : result.error);
      if (result.success) router.refresh();
    });
  }
  if (!reports.length) return <p className="text-sm text-muted-foreground">No open reports.</p>;
  return <div className="space-y-3">
    <label className="block text-sm font-semibold">Moderation reason
      <input className="mt-1 w-full rounded border bg-background p-2 font-normal" value={reason} maxLength={1000}
        onChange={event => setReason(event.target.value)} />
    </label>
    {status && <p role="status">{status}</p>}
    {reports.map(report => <Card key={report.id} className="space-y-3 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{report.target === "COMMENT" ? "Chapter discussion" : "Novel review"} · {report.reason.toLowerCase()} · {report.novelTitle ?? "Content removed"}</p>
        {report.url && <Link className="text-sm underline" href={report.url}>Open context</Link>}
      </header>
      {report.details && <p className="text-sm">Reporter note: {report.details}</p>}
      {report.content && <blockquote className="whitespace-pre-wrap border-l-2 pl-3 text-sm">{report.content}</blockquote>}
      {report.rating !== null && <p className="text-sm">Rating: {report.rating} / 5</p>}
      {report.hidden && <p className="text-xs font-semibold text-amber-700">Already hidden</p>}
      <div className="flex flex-wrap gap-2">
        {!report.hidden && <Button size="sm" disabled={pending} onClick={() => run(report, "HIDE")}>{report.target === "COMMENT" ? "Hide comment" : "Hide review"}</Button>}
        {report.hidden && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(report, "RESTORE")}>Restore</Button>}
        {report.target === "REVIEW" && report.rating !== null && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(report, "REMOVE_RATING")}>Remove rating</Button>}
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(report, "DISMISSED")}>Dismiss</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(report, "RESOLVED")}>Resolve without change</Button>
      </div>
    </Card>)}
  </div>;
}
