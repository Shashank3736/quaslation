"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveNovelReview } from "@/lib/actions/community";

export function ReviewForm({ novelId, rating: initialRating, content: initialContent }: {
  novelId: number; rating: number; content: string;
}) {
  const [rating, setRating] = useState(initialRating);
  const [content, setContent] = useState(initialContent);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveNovelReview({ novelId, rating, content });
      setStatus(result.success ? "Review saved." : result.error);
      if (result.success) router.refresh();
    });
  }}>
    <label className="block font-semibold">Your rating
      <select aria-label="Rating out of five" value={rating} onChange={event => setRating(Number(event.target.value))}
        className="ml-3 rounded border bg-background p-2">
        {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}
      </select>
    </label>
    <label className="block font-semibold">Review · optional
      <Textarea value={content} maxLength={4000} onChange={event => setContent(event.target.value)} className="mt-1 min-h-24 font-normal" />
    </label>
    <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save review"}</Button>
    {status && <p role="status" className="text-sm">{status}</p>}
  </form>;
}
