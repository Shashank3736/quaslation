"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { saveNovelReview } from "@/lib/actions/community";

export function ReviewForm({ novelId, rating: initialRating, content: initialContent }: {
  novelId: number; rating: number; content: string;
}) {
  const [rating, setRating] = useState(initialRating);
  const [content, setContent] = useState(initialContent);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const fieldClass = "h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 text-sm text-[#1D1A24] outline-none transition-colors focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25";

  return <form className="space-y-4" onSubmit={event => {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveNovelReview({ novelId, rating, content });
      setStatus(result.success ? "Review saved." : result.error);
      if (result.success) router.refresh();
    });
  }}>
    <label className="flex max-w-xs flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Your rating
      <select aria-label="Rating out of five" value={rating} onChange={event => setRating(Number(event.target.value))}
        className={fieldClass}>
        {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}
      </select>
    </label>
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">
      Review <span className="font-normal text-[#746D7D] dark:text-[#A8A3B5]">· optional</span>
      <textarea value={content} maxLength={4000} onChange={event => setContent(event.target.value)}
        className="min-h-28 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 py-2 text-sm font-normal text-[#1D1A24] outline-none transition-colors focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25" />
    </label>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="editorial" disabled={pending}>{pending ? "Saving…" : "Save review"}</Button>
      {status && <p role="status" className="text-sm text-[#655F6D] dark:text-[#AAA5B7]">{status}</p>}
    </div>
  </form>;
}
