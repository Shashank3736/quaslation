import Link from "next/link";
import { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCachedCatalogNovels, getCachedCatalogTerms, CatalogFilters } from "@/lib/db/catalog";
import { CatalogFilterForm } from "./_components/catalog-filter-form";
import { CatalogNovelCard } from "./_components/catalog-novel-card";
import { StaffPickCard } from "./_components/staff-pick-card";

export const metadata: Metadata = {
  title: "Discover novels",
  description:
    "Search Quaslation's fan-translated novels by title, creator, genre, tag and translation status.",
};
export const revalidate = 600;

const VALID_STATUSES = ["ONGOING", "COMPLETED", "HIATUS", "CANCELLED", "UNKNOWN"];

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NovelList({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters: CatalogFilters = {
    q: first(params.q),
    genre: first(params.genre),
    tag: first(params.tag),
    status: first(params.status),
  };
  const [novels, genres, tags] = await Promise.all([
    getCachedCatalogNovels(filters),
    getCachedCatalogTerms("GENRE"),
    getCachedCatalogTerms("TAG"),
  ]);

  const effectiveStatus =
    filters.status && VALID_STATUSES.includes(filters.status) ? filters.status : undefined;
  const hasFilters = Boolean(
    filters.q?.trim() || filters.genre?.trim() || filters.tag?.trim() || effectiveStatus
  );

  const staffPicks = novels
    .filter((item) => item.staffPick && item.publicChapterCount > 0)
    .sort(
      (a, b) =>
        (a.staffPick?.displayOrder ?? 0) - (b.staffPick?.displayOrder ?? 0)
    );
  const featured = staffPicks[0];

  return (
    <div className="flex-1 bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <section
        aria-labelledby="catalog-heading"
        className="border-b border-[#E7E0D6] dark:border-[#272531]"
      >
        <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-end lg:gap-10 lg:px-8">
          <div className="flex flex-col items-start gap-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center rounded-full bg-[#EAF2FF] px-3 py-1 text-xs font-semibold leading-none text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]">
                Quaslation library
              </span>
              <span className="text-xs font-medium tracking-[0.02em] text-[#6A6472] dark:text-[#A9A4B6]">
                Curated fan translations
              </span>
            </div>

            <h1
              id="catalog-heading"
              className="text-balance font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3.25rem] lg:text-[3.5rem]"
            >
              Find your next world.
            </h1>

            <p className="max-w-xl text-pretty text-base leading-7 text-[#625C6B] dark:text-[#B5B0C0] sm:text-lg sm:leading-8">
              Explore translated stories by title, creator, genre, tags, and release status.
            </p>
          </div>

          {featured && (
            <aside
              aria-label="Editor pick"
              className="flex flex-col gap-2 rounded-[5px] border border-[#E3DCD2] bg-white p-4 dark:border-[#302E3A] dark:bg-[#1B1A22] lg:col-span-4"
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8F4A22] dark:text-[#FFC5A3]">
                Editor pick
              </span>
              <Link
                href={`/novels/${featured.slug}`}
                className="group flex items-center justify-between gap-3 rounded-[3px] font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em] transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]"
              >
                <span className="line-clamp-2">{featured.title}</span>
                <ArrowRight
                  className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <span className="text-[11px] font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">
                {featured.publicChapterCount} public{" "}
                {featured.publicChapterCount === 1 ? "chapter" : "chapters"}
                {featured.ratingAverage !== null
                  ? ` · ★ ${featured.ratingAverage.toFixed(1)}`
                  : ""}
              </span>
            </aside>
          )}
        </div>
      </section>

      <section
        aria-label="Catalog search and filters"
        className="border-b border-[#E7E0D6] dark:border-[#272531]"
      >
        <div className="mx-auto w-full max-w-[1024px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <CatalogFilterForm
            filters={filters}
            genres={genres}
            tags={tags}
            resultCount={novels.length}
          />
        </div>
      </section>

      {featured && !hasFilters && (
        <section
          aria-labelledby="staff-picks-heading"
          className="border-b border-[#E7E0D6] bg-[#F5F1EB] dark:border-[#272531] dark:bg-[#17161D]"
        >
          <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">
                Curated by the team
              </span>
              <h2
                id="staff-picks-heading"
                className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl"
              >
                Staff picks
              </h2>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {staffPicks.slice(0, 4).map((item) => (
                <StaffPickCard key={item.id} novel={item} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="catalog-results-heading">
        <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <h2
            id="catalog-results-heading"
            className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl"
          >
            {hasFilters ? "Search results" : "All novels"}
          </h2>

          {novels.length ? (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {novels.map((item) => (
                <CatalogNovelCard key={item.id} novel={item} />
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-8 text-center dark:border-[#34323F] dark:bg-[#1B1A22]">
              <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">
                No matching titles
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                Try another title, creator, genre, tag, or translation status.
              </p>
              {hasFilters && (
                <Button variant="editorialOutline" asChild className="mt-5">
                  <Link href="/novels">Clear filters</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
