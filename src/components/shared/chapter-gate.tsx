import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { getSignInUrl } from "@/lib/auth/redirect";
import { readerChapterPath, type ReaderChapter } from "@/lib/reader";
import { Button } from "../ui/button";

function formatPublicDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function ChapterGate({ chapter, novelSlug }: { chapter: ReaderChapter; novelSlug: string }) {
  const volumeLabel = chapter.volumeNumber >= 0 ? `Volume ${chapter.volumeNumber}` : "";
  return (
    <article aria-labelledby={`chapter-${chapter.id}-gate-title`} className="border-b border-current/15 bg-inherit text-current">
      <div className="mx-auto w-full max-w-[720px] px-4 py-12 sm:px-6 sm:py-16">
        <header className="flex flex-col gap-3 border-b border-current/15 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-current/65">
            <span className="tabular-nums">
              {volumeLabel ? `${volumeLabel} · ` : ""}Chapter {chapter.number}
            </span>
            {chapter.publishedAt && (
              <time dateTime={chapter.publishedAt} className="font-medium normal-case tracking-normal text-current/55">
                Public unlock {formatPublicDate(chapter.publishedAt)}
              </time>
            )}
          </div>
          <h1 id={`chapter-${chapter.id}-gate-title`} className="text-balance font-[family-name:var(--font-newsreader)] text-[2.15rem] font-medium leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">
            {chapter.title}
          </h1>
        </header>

        <div className="mt-8 flex flex-col gap-6">
          {chapter.preview && (
            <p className="whitespace-pre-wrap text-pretty font-[family-name:var(--font-newsreader)] text-lg leading-8">
              {chapter.preview}…
            </p>
          )}

          <section aria-labelledby={`chapter-${chapter.id}-early-access-heading`} className="rounded-[5px] border border-[#E4DDD3] bg-white p-5 text-[#1D1A24] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:text-[#F3EFE7] sm:p-6">
            <span className="inline-flex items-center rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
              Early access
            </span>
            <h2 id={`chapter-${chapter.id}-early-access-heading`} className="mt-3 font-[family-name:var(--font-newsreader)] text-2xl font-medium leading-tight tracking-[-0.02em]">
              Early access
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
              Sign in for free to read now.
              {chapter.publishedAt && (
                <> Public access starts <time dateTime={chapter.publishedAt} className="tabular-nums">{formatPublicDate(chapter.publishedAt)}</time>.</>
              )}
            </p>
            <Button variant="editorial" asChild className="mt-5 gap-2">
              <Link href={getSignInUrl(readerChapterPath(novelSlug, chapter.slug))}>
                Sign in to read
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </section>
        </div>
      </div>
    </article>
  );
}
