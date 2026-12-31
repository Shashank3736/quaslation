"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

export interface ReleaseCardData {
  number: number;
  title: string;
  slug: string;
  description: string;
  publishedAt: Date | string | null;
  publicAt: Date | string | null;
  createdAt: Date | string;
  novel: {
    title: string;
    slug: string;
  };
}

function plainText(value: string) {
  return value.replace(/\\n|\\r/g, " ").replace(/\s+/g, " ").trim();
}

function relativeTime(date: Date) {
  const difference = Date.now() - date.getTime();
  if (difference < 60_000) return "just now";
  const minutes = Math.floor(difference / 60_000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

function unlockDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(date);
}

export function ReleaseCard({ chapter, premium }: { chapter: ReleaseCardData; premium: boolean }) {
  const chapterHref = `/novels/${chapter.novel.slug}/${chapter.slug}`;
  const novelHref = `/novels/${chapter.novel.slug}`;
  const releaseDate = new Date(chapter.publishedAt || chapter.createdAt);
  const publicDate = chapter.publicAt ? new Date(chapter.publicAt) : null;
  const description = plainText(chapter.description);

  return (
    <article
      aria-label={`Chapter ${chapter.number}: ${chapter.title}`}
      className="flex h-full flex-col justify-between gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-5 transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8] sm:p-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={novelHref}
            title={chapter.novel.title}
            aria-label={`View novel: ${chapter.novel.title}`}
            className="min-w-0 truncate rounded-[2px] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]"
          >
            {chapter.novel.title}
          </Link>
          {premium ? (
            <span className="inline-flex shrink-0 items-center rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
              Early access
            </span>
          ) : (
            <time
              dateTime={releaseDate.toISOString()}
              title={releaseDate.toLocaleString()}
              suppressHydrationWarning
              className="shrink-0 text-[11px] font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]"
            >
              {relativeTime(releaseDate)}
            </time>
          )}
        </div>

        <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em]">
          <Link
            href={chapterHref}
            title={chapter.title}
            className="rounded-[2px] transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]"
          >
            Chapter {chapter.number}: {chapter.title}
          </Link>
        </h3>

        {description && (
          <p className="line-clamp-2 text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
            {description}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#EEE8DF] pt-4 text-[11px] font-medium text-[#746D7D] dark:border-[#2C2A35] dark:text-[#A8A3B5]">
        {premium && publicDate ? (
          <time
            dateTime={publicDate.toISOString()}
            title={publicDate.toLocaleString()}
            suppressHydrationWarning
            className="tabular-nums"
          >
            Unlocks {unlockDate(publicDate)}
          </time>
        ) : (
          <span className="tabular-nums">{premium ? "Early access" : "Public chapter"}</span>
        )}

        <Link
          href={chapterHref}
          className="inline-flex items-center gap-1 rounded-[2px] text-sm font-semibold text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]"
        >
          {premium ? "View early access" : "Read chapter"}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </footer>
    </article>
  );
}
