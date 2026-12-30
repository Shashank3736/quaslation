"use client";

import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportCommunityContent } from "@/lib/actions/community";

export function CommunityReportButton({ target, targetId }: { target: "COMMENT" | "REVIEW"; targetId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("OTHER");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const fieldClass = "rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-1.5 text-xs text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25";
  return <div className="inline-flex flex-col items-start gap-2">
    {!open ? <Button size="sm" variant="editorialGhost" onClick={() => setOpen(true)}><Flag className="mr-1 size-3.5" aria-hidden="true" />Report</Button> : <>
      <label className="text-xs text-[#655F6D] dark:text-[#AAA5B7]">Reason
        <select value={reason} onChange={event => setReason(event.target.value)} className={`ml-2 ${fieldClass}`}>
          <option value="SPOILER">Unmarked spoiler</option><option value="HARASSMENT">Harassment</option>
          <option value="SPAM">Spam</option><option value="OTHER">Other</option>
        </select>
      </label>
      <textarea value={details} onChange={event => setDetails(event.target.value)} maxLength={1000}
        aria-label="Report details" placeholder="Optional context" className={`w-64 ${fieldClass}`} />
      <div className="flex gap-2">
        <Button size="sm" variant="editorial" disabled={pending} onClick={() => startTransition(async () => {
          const result = await reportCommunityContent({ target, targetId, reason: reason as "SPOILER" | "HARASSMENT" | "SPAM" | "OTHER", details });
          setMessage(result.success ? "Report sent." : result.error);
          if (result.success) setOpen(false);
        })}>{pending ? "Sending…" : "Send report"}</Button>
        <Button size="sm" variant="editorialGhost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </>}
    {message && <p role="status" className="text-xs text-[#655F6D] dark:text-[#AAA5B7]">{message}</p>}
  </div>;
}
