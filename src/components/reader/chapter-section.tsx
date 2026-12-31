"use client";

import { memo } from "react";
import type { ReaderChapter } from "@/lib/reader";

function formatReaderDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

export const ChapterSection = memo(function ChapterSection({ chapter }: { chapter: ReaderChapter }) {
  const volumeLabel = chapter.volumeNumber >= 0 ? `Volume ${chapter.volumeNumber}` : "";
  const publishedDate = chapter.publishedAt ? new Date(chapter.publishedAt) : null;

  return <section aria-labelledby={`chapter-${chapter.id}-title`} className="border-b border-current/15">
    <div className="mx-auto w-[min(var(--reader-width),calc(100%_-_2rem))] py-10 font-[family-name:var(--reader-font)] text-[length:var(--reader-size)] leading-[var(--reader-line)] text-pretty [overflow-wrap:anywhere] sm:w-[min(var(--reader-width),calc(100%_-_clamp(2rem,7vw,6rem)))] sm:py-16">
      <div data-reader-chapter={chapter.id}>
        <header className="mb-10 border-b border-current/15 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 font-[family-name:var(--font-manrope)] text-[11px] font-semibold uppercase tracking-[0.14em] text-current/70">
            <span className="tabular-nums">{volumeLabel ? `${volumeLabel} · ` : ""}Chapter {chapter.number}</span>
            {publishedDate && (
              <time dateTime={publishedDate.toISOString()} suppressHydrationWarning className="font-medium normal-case tracking-normal text-current/55">
                Published {formatReaderDate(publishedDate)}
              </time>
            )}
          </div>
          <h1 id={`chapter-${chapter.id}-title`} className="mt-3 font-[family-name:var(--font-newsreader)] text-[clamp(1.9rem,5vw,2.6rem)] font-medium leading-[1.12] tracking-[-0.03em] text-balance">{chapter.title}</h1>
        </header>

        <article
          data-reader-article={chapter.id}
          aria-label={`Chapter ${chapter.number} content`}
          className="[&_a]:underline [&_blockquote]:my-[var(--reader-gap)] [&_blockquote]:border-l-2 [&_blockquote]:border-current [&_blockquote]:pl-[1em] [&_hr]:mx-auto [&_hr]:my-[2em] [&_hr]:w-1/4 [&_hr]:opacity-40 [&_h1]:mb-[0.6em] [&_h1]:mt-[1.5em] [&_h1]:text-[1.25em] [&_h1]:font-semibold [&_h2]:mb-[0.6em] [&_h2]:mt-[1.5em] [&_h2]:text-[1.25em] [&_h2]:font-semibold [&_h3]:mb-[0.6em] [&_h3]:mt-[1.5em] [&_h3]:text-[1.25em] [&_h3]:font-semibold [&_h4]:mb-[0.6em] [&_h4]:mt-[1.5em] [&_h4]:text-[1.25em] [&_h4]:font-semibold [&_h5]:mb-[0.6em] [&_h5]:mt-[1.5em] [&_h5]:text-[1.25em] [&_h5]:font-semibold [&_h6]:mb-[0.6em] [&_h6]:mt-[1.5em] [&_h6]:text-[1.25em] [&_h6]:font-semibold [&_img]:my-[var(--reader-gap)] [&_ol]:my-[var(--reader-gap)] [&_ol]:pl-[1.4em] [&_ol]:[list-style:revert] [&_p]:my-[var(--reader-gap)] [&_pre]:my-[var(--reader-gap)] [&_pre]:block [&_pre]:overflow-x-auto [&_table]:my-[var(--reader-gap)] [&_table]:block [&_table]:overflow-x-auto [&_ul]:my-[var(--reader-gap)] [&_ul]:pl-[1.4em] [&_ul]:[list-style:revert] [&_[data-passage]]:my-[var(--reader-gap)]"
        >
          <div dangerouslySetInnerHTML={{ __html: chapter.html ?? "" }} />
        </article>
      </div>
    </div>
  </section>;
});
