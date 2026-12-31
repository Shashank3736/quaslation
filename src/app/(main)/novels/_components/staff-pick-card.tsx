import Link from "next/link";
import { NovelCover } from "@/components/shared/novel-cover";
import { getCachedCatalogNovels } from "@/lib/db/catalog";

type CatalogNovel = Awaited<ReturnType<typeof getCachedCatalogNovels>>[number];

function plainText(value: string) {
  return value.replace(/\\n|\\r/g, " ").replace(/\s+/g, " ").trim();
}

export function StaffPickCard({ novel }: { novel: CatalogNovel }) {
  const description = plainText(novel.staffPick?.note?.trim() || novel.richText.text);

  return (
    <Link
      href={`/novels/${novel.slug}`}
      title={novel.title}
      className="group flex h-full flex-col gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-4 transition-colors hover:border-[#B7C2EB] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8] dark:focus-visible:outline-[#93A5FF] sm:flex-row sm:gap-5 sm:p-5"
    >
      <div className="relative aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-[3px] border border-[#E4DDD3] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E] sm:w-28">
        <NovelCover
          src={novel.thumbnail}
          fallback="brand"
          alt={`Cover art for ${novel.title}`}
          sizes="(max-width: 640px) 96px, 112px"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
            Staff pick
          </span>
          {novel.ratingAverage !== null && (
            <span
              className="text-xs font-medium tabular-nums text-[#655F6D] dark:text-[#AAA5B7]"
              aria-label={`Rated ${novel.ratingAverage.toFixed(1)} out of 5 from ${novel.ratingCount} public ${novel.ratingCount === 1 ? "rating" : "ratings"}`}
            >
              ★ {novel.ratingAverage.toFixed(1)}
            </span>
          )}
        </div>

        <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em] transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF]">
          {novel.title}
        </h3>

        {description && (
          <p className="line-clamp-3 text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
            {description}
          </p>
        )}
      </div>
    </Link>
  );
}
