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
  return <div className="inline-flex flex-col items-start gap-2">
    {!open ? <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Flag className="mr-1 h-3.5 w-3.5" />Report</Button> : <>
      <label className="text-xs">Reason
        <select value={reason} onChange={event => setReason(event.target.value)} className="ml-2 rounded border bg-background p-1">
          <option value="SPOILER">Unmarked spoiler</option><option value="HARASSMENT">Harassment</option>
          <option value="SPAM">Spam</option><option value="OTHER">Other</option>
        </select>
      </label>
      <textarea value={details} onChange={event => setDetails(event.target.value)} maxLength={1000}
        aria-label="Report details" placeholder="Optional context" className="w-64 rounded border bg-background p-2 text-xs" />
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={() => startTransition(async () => {
          const result = await reportCommunityContent({ target, targetId, reason: reason as "SPOILER" | "HARASSMENT" | "SPAM" | "OTHER", details });
          setMessage(result.success ? "Report sent." : result.error);
          if (result.success) setOpen(false);
        })}>{pending ? "Sending…" : "Send report"}</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </>}
    {message && <p role="status" className="text-xs">{message}</p>}
  </div>;
}
