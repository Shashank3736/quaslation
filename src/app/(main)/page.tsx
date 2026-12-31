import { ContinueReading } from "@/components/reader/library";
import { getCurrentProfile } from "@/lib/auth/server";
import { Button } from "@/components/ui/button";
import { NovelCover } from "@/components/shared/novel-cover";
import { RecommendedNovels } from "@/components/shared/recommended-novels";
import { getCachedCatalogNovels } from "@/lib/db/catalog";
import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";

const features = [
  {
    title: "Editorial reading",
    description:
      "Adjust typefaces, line spacing, and paper contrast, then resume at your saved paragraph.",
  },
  {
    title: "Regular releases",
    description:
      "Follow series to see public chapter counts, upcoming unlock dates, and early-access schedules.",
  },
  {
    title: "Reader community",
    description:
      "Share chapter commentary with spoiler controls, write series reviews, and organize your personal library.",
  },
];

function statusLabel(status: string) {
  return status === "UNKNOWN"
    ? "Status unknown"
    : status.charAt(0) + status.slice(1).toLowerCase();
}

function plainText(value: string) {
  return value.replace(/\\n|\\r/g, " ").replace(/\s+/g, " ").trim();
}

export default async function MainPage() {
  const [profile, allNovels] = await Promise.all([
    getCurrentProfile(),
    getCachedCatalogNovels(),
  ]);
  const owner = profile?.id ?? null;
  const catalog = allNovels.filter(book => book.publicChapterCount > 0);
  const picks = catalog
    .filter(item => item.staffPick)
    .sort(
      (a, b) =>
        (a.staffPick?.displayOrder ?? 0) - (b.staffPick?.displayOrder ?? 0)
    );
  const featured = picks[0] ?? catalog[0];
  const featuredDescription = featured
    ? plainText(featured.staffPick?.note?.trim() || featured.richText.text)
    : "";

  return (
    <div className="flex-1 bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <section aria-labelledby="hero-heading" className="border-b border-[#E7E0D6] dark:border-[#272531]">
        <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-20">
          <div className="flex flex-col items-start gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center rounded-full bg-[#EAF2FF] px-3 py-1 text-xs font-semibold leading-none text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]">
                Editorial edition
              </span>
              <span className="text-xs font-medium tracking-[0.02em] text-[#6A6472] dark:text-[#A9A4B6]">
                {catalog.length > 0
                  ? `${catalog.length} translated series`
                  : "New translations ahead"}
              </span>
            </div>

            <h1 id="hero-heading" className="text-balance font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3.25rem] lg:text-[3.5rem]">
              Stories beyond the familiar.
            </h1>

            <p className="max-w-xl text-pretty text-base leading-7 text-[#625C6B] dark:text-[#B5B0C0] sm:text-lg sm:leading-8">
              Discover fan-translated web novels from across Asia in a calm,
              distraction-free reading room with clean typography, chapter
              tracking, and regular releases.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="editorial" size="lg" asChild className="gap-2">
                <Link href="/novels">
                  <BookOpen className="size-[18px]" aria-hidden="true" />
                  Browse the catalog
                </Link>
              </Button>
              {featured && (
                <Button variant="editorialOutline" size="lg" asChild>
                  <Link href={`/novels/${featured.slug}`}>
                    {featured.staffPick ? "Read staff pick" : "Explore this novel"}
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <div>
            {featured ? (
              <Link
                href={`/novels/${featured.slug}`}
                title={featured.title}
                aria-label={`${featured.staffPick ? "Staff pick" : "Featured novel"}: ${featured.title}`}
                className="group grid grid-cols-[104px_minmax(0,1fr)] gap-4 rounded-[6px] border border-[#E3DCD2] bg-white p-4 transition-colors hover:border-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#93A5FF] dark:focus-visible:outline-[#93A5FF] sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-5 sm:p-5"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] border border-[#E3DCD2] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E]">
                  <NovelCover
                    src={featured.thumbnail}
                    fallback="brand"
                    alt={`Cover art for ${featured.title}`}
                    sizes="(max-width: 640px) 104px, 132px"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>

                <div className="flex min-w-0 flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
                        {featured.staffPick ? "Staff pick" : "Featured novel"}
                      </span>
                      {featured.ratingAverage !== null && (
                        <span
                          className="text-xs font-medium tabular-nums text-[#6A6472] dark:text-[#AAA5B7]"
                          aria-label={`Rated ${featured.ratingAverage.toFixed(1)} out of 5 from ${featured.ratingCount} public ${featured.ratingCount === 1 ? "rating" : "ratings"}`}
                        >
                          ★ {featured.ratingAverage.toFixed(1)}
                        </span>
                      )}
                    </div>

                    <h2 className="line-clamp-3 font-[family-name:var(--font-newsreader)] text-[1.35rem] font-semibold leading-tight tracking-[-0.015em] transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF] sm:text-2xl">
                      {featured.title}
                    </h2>

                    {featuredDescription && (
                      <p className="line-clamp-2 text-sm leading-6 text-[#655F6D] dark:text-[#AEA8B9]">
                        {featuredDescription}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#EEE8DF] pt-3 text-xs font-medium text-[#655F6D] dark:border-[#2C2A35] dark:text-[#AAA5B7]">
                    <span className="whitespace-nowrap tabular-nums">
                      {featured.publicChapterCount} public{" "}
                      {featured.publicChapterCount === 1 ? "chapter" : "chapters"}
                      {featured.translationStatus !== "UNKNOWN"
                        ? ` · ${statusLabel(featured.translationStatus).toLowerCase()}`
                        : ""}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[#3F52CE] dark:text-[#9FB0FF]">
                      Open
                      <ArrowRight
                        className="size-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </div>
              </Link>
            ) : (
              <div className="rounded-[6px] border border-dashed border-[#D8D0C6] p-8 text-center dark:border-[#34323F]">
                <p className="font-[family-name:var(--font-newsreader)] text-xl font-medium">
                  The shelves are being prepared.
                </p>
                <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                  New translations will appear here as soon as they are ready.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <ContinueReading
        key={owner}
        owner={owner}
        variant="editorial"
        limit={2}
      />

      <RecommendedNovels
        title="Discover something new"
        variant="editorial"
        limit={4}
      />

      <section aria-labelledby="reading-experience-heading" className="border-b border-[#E7E0D6] dark:border-[#272531]">
        <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-4">
            <h2 id="reading-experience-heading" className="text-balance font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
              Built for long reading sessions.
            </h2>
            <p className="mt-4 text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base sm:leading-7">
              Every page strips away visual noise so the translation stays
              effortless to follow.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-7 sm:grid-cols-3 sm:gap-6 lg:col-span-8">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="border-t border-[#DDD5CA] pt-4 dark:border-[#302E3A]"
              >
                <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="latest-releases-heading" className="bg-[#F4F0E9] dark:bg-[#17161D]">
        <div className="mx-auto flex w-full max-w-[1024px] flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6 sm:py-12 lg:px-8">
          <div className="max-w-xl">
            <h2 id="latest-releases-heading" className="font-[family-name:var(--font-newsreader)] text-2xl font-medium leading-tight tracking-[-0.02em] sm:text-3xl">
              Latest releases
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base">
              See recently published public chapters and upcoming early-access
              unlocks.
            </p>
          </div>
          <Button variant="editorial" asChild className="shrink-0 gap-2">
            <Link href="/home">
              View latest releases
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
