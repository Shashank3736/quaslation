import Link from "next/link";
import { NovelCover } from "@/components/shared/novel-cover";
import { getCachedCatalogNovels } from "@/lib/db/catalog";

type CatalogNovel = Awaited<ReturnType<typeof getCachedCatalogNovels>>[number];

function plainText(value: string) {
  return value.replace(/\\n|\\r/g, " ").replace(/\s+/g, " ").trim();
}

function statusLabel(status: string) {
  return status === "UNKNOWN"
    ? "Status unknown"
    : status.charAt(0) + status.slice(1).toLowerCase();
}

export function CatalogNovelCard({ novel }: { novel: CatalogNovel }) {
  const description = plainText(novel.richText.text);
  const creditLine = novel.credits
    .slice(0, 2)
    .map((credit) => `${credit.role}: ${credit.name}`)
    .join(" · ");
  const hasKnownTotal =
    novel.totalChapterCount !== null &&
    novel.totalChapterCount > 0 &&
    novel.publicProgress !== null;
  const chapterSummary = hasKnownTotal
    ? `${novel.publicChapterCount} of ${novel.totalChapterCount} chapters public (${novel.publicProgress}%)`
    : `${novel.publicChapterCount} public ${novel.publicChapterCount === 1 ? "chapter" : "chapters"}`;
  const hasBadges = Boolean(
    novel.staffPick || novel.nextUnlockAt || novel.genres[0] || novel.tags[0]
  );

  return (
    <Link
      href={`/novels/${novel.slug}`}
      title={novel.title}
      className="group flex h-full flex-col justify-between gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-4 transition-colors hover:border-[#B7C2EB] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8] dark:focus-visible:outline-[#93A5FF] sm:p-5"
    >
      <div className="flex gap-4 sm:gap-5">
        <div className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-[3px] border border-[#E4DDD3] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E] sm:w-24 lg:w-28">
          <NovelCover
            src={novel.thumbnail}
            fallback="brand"
            alt={`Cover art for ${novel.title}`}
            sizes="(max-width: 640px) 80px, (max-width: 1024px) 96px, 112px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {hasBadges && (
            <div className="flex flex-wrap items-center gap-1.5">
              {novel.staffPick && (
                <span className="inline-flex rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[10px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
                  Staff pick
                </span>
              )}
              {novel.nextUnlockAt && (
                <span className="inline-flex rounded-full bg-[#EAF2FF] px-2.5 py-1 text-[10px] font-semibold leading-none text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]">
                  Early access
                </span>
              )}
              {novel.genres[0] && (
                <span className="inline-flex rounded-full border border-[#E4DDD3] px-2.5 py-1 text-[10px] font-medium leading-none text-[#655F6D] dark:border-[#3A3845] dark:text-[#AAA5B7]">
                  {novel.genres[0].label}
                </span>
              )}
              {novel.tags[0] && (
                <span className="inline-flex rounded-full border border-[#E4DDD3] px-2.5 py-1 text-[10px] font-medium leading-none text-[#655F6D] dark:border-[#3A3845] dark:text-[#AAA5B7]">
                  {novel.tags[0].label}
                </span>
              )}
            </div>
          )}

          <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em] transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF]">
            {novel.title}
          </h3>

          {novel.originalTitle && (
            <p
              className="line-clamp-1 text-xs text-[#746D7D] dark:text-[#A8A3B5]"
              title={novel.originalTitle}
            >
              {novel.originalTitle}
            </p>
          )}

          {creditLine && (
            <p className="line-clamp-1 text-xs font-medium text-[#655F6D] dark:text-[#AAA5B7]">
              {creditLine}
            </p>
          )}

          {description && (
            <p className="line-clamp-2 text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
              {description}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {novel.warnings.length > 0 && (
          <p className="text-xs leading-5 text-[#8A5A17] dark:text-[#F3C77B]">
            Content notes: {novel.warnings.map((warning) => warning.label).join(", ")}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#EEE8DF] pt-3 text-[11px] font-medium text-[#746D7D] dark:border-[#2C2A35] dark:text-[#A8A3B5]">
          <span className="tabular-nums">
            {statusLabel(novel.translationStatus)} · {chapterSummary}
          </span>
          {novel.ratingAverage !== null && (
            <span
              className="shrink-0 tabular-nums"
              aria-label={`Rated ${novel.ratingAverage.toFixed(1)} out of 5 from ${novel.ratingCount} public ${novel.ratingCount === 1 ? "rating" : "ratings"}`}
            >
              ★ {novel.ratingAverage.toFixed(1)} ({novel.ratingCount})
            </span>
          )}
        </div>
        {novel.nextUnlockAt && (
          <p className="text-[11px] font-medium text-[#746D7D] dark:text-[#A8A3B5]">
            Next public unlock{" "}
            <time dateTime={novel.nextUnlockAt}>
              {new Date(novel.nextUnlockAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              })}
            </time>
          </p>
        )}
      </div>
    </Link>
  );
}
