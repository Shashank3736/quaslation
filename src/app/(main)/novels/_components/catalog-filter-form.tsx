import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogFilters } from "@/lib/db/catalog";

type CatalogTerm = {
  label: string;
  slug: string;
};

const STATUS_OPTIONS = ["ONGOING", "COMPLETED", "HIATUS", "CANCELLED", "UNKNOWN"] as const;

function statusLabel(status: string) {
  return status === "UNKNOWN" ? "Status unknown" : status.charAt(0) + status.slice(1).toLowerCase();
}

const fieldClass =
  "h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 text-sm text-[#1D1A24] outline-none transition-colors placeholder:text-[#8A8392] focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:placeholder:text-[#8F899B] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25";

export function CatalogFilterForm({
  filters,
  genres,
  tags,
  resultCount,
}: {
  filters: CatalogFilters;
  genres: CatalogTerm[];
  tags: CatalogTerm[];
  resultCount: number;
}) {
  return (
    <form
      action="/novels"
      method="get"
      className="flex flex-col gap-4 rounded-[5px] border border-[#E3DCD2] bg-white p-4 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-6"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7] lg:col-span-2">
          <span>Search titles, creators, tags</span>
          <span className="relative block">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#746D7D] dark:text-[#A8A3B5]"
              aria-hidden="true"
            />
            <input
              name="q"
              type="search"
              defaultValue={filters.q ?? ""}
              placeholder="Title, alternate title, author…"
              className={`${fieldClass} pl-9`}
            />
          </span>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">
          <span>Genre</span>
          <select name="genre" defaultValue={filters.genre ?? ""} className={fieldClass}>
            <option value="">All genres</option>
            {genres.map((term) => (
              <option key={term.slug} value={term.slug}>
                {term.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">
          <span>Tag</span>
          <select name="tag" defaultValue={filters.tag ?? ""} className={fieldClass}>
            <option value="">All tags</option>
            {tags.map((term) => (
              <option key={term.slug} value={term.slug}>
                {term.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">
          <span>Translation status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={fieldClass}>
            <option value="">Any status</option>
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE8DF] pt-4 dark:border-[#2C2A35]">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="submit" variant="editorial">
            Search catalog
          </Button>
          <Button variant="editorialOutline" asChild>
            <Link href="/novels">Clear filters</Link>
          </Button>
        </div>
        <p
          className="text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]"
          aria-live="polite"
        >
          {resultCount} {resultCount === 1 ? "title" : "titles"}
        </p>
      </div>
    </form>
  );
}
