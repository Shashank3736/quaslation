import Link from "next/link";
import { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCachedCatalogNovels, getCachedCatalogTerms, CatalogFilters } from "@/lib/db/catalog";
import { NovelCover } from "@/components/shared/novel-cover";

export const metadata: Metadata = {
  title: "Discover novels",
  description: "Search Quaslation's fan-translated novels by title, creator, genre, tag and translation status.",
};
export const revalidate = 600;

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function statusLabel(status: string) {
  return status === "UNKNOWN" ? "Status unknown" : status[0] + status.slice(1).toLowerCase();
}

export default async function NovelList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters: CatalogFilters = {
    q: first(params.q), genre: first(params.genre), tag: first(params.tag), status: first(params.status),
  };
  const [novels, genres, tags] = await Promise.all([
    getCachedCatalogNovels(filters), getCachedCatalogTerms("GENRE"), getCachedCatalogTerms("TAG"),
  ]);
  const staffPicks = novels.filter(item => item.staffPick && item.publicChapterCount > 0)
    .sort((a, b) => (a.staffPick?.displayOrder ?? 0) - (b.staffPick?.displayOrder ?? 0));
  const featured = staffPicks[0];

  return <div className="space-y-10 p-4 sm:p-6">
    <section className="relative isolate overflow-hidden rounded-3xl border bg-slate-950 text-white">
      {featured && <NovelCover src={featured.thumbnail} alt="" sizes="100vw" className="-z-10 object-cover opacity-25" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/90 to-indigo-950/50" />
      <div className="max-w-3xl px-6 py-14 sm:px-12 sm:py-20">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-cyan-200">Quaslation library</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">Find your next world.</h1>
        <p className="mt-5 max-w-xl text-base text-slate-200 sm:text-lg">Explore translated stories by title, creator, genre, tags, and release status.</p>
        {featured && <p className="mt-6 text-sm text-slate-200">Editor pick: <Link className="font-semibold text-white underline underline-offset-4" href={`/novels/${featured.slug}`}>{featured.title}</Link></p>}
      </div>
    </section>

    <form action="/novels" method="get" className="grid grid-cols-1 gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="flex flex-col gap-1 text-sm font-medium lg:col-span-2">Search titles, creators, tags
        <input name="q" defaultValue={filters.q} placeholder="Title, alternate title, author…" className="h-10 rounded-md border bg-background px-3" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Genre
        <select name="genre" defaultValue={filters.genre ?? ""} className="h-10 rounded-md border bg-background px-3">
          <option value="">All genres</option>{genres.map(term => <option key={term.slug} value={term.slug}>{term.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Tag
        <select name="tag" defaultValue={filters.tag ?? ""} className="h-10 rounded-md border bg-background px-3">
          <option value="">All tags</option>{tags.map(term => <option key={term.slug} value={term.slug}>{term.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">Translation status
        <select name="status" defaultValue={filters.status ?? ""} className="h-10 rounded-md border bg-background px-3">
          <option value="">Any status</option>
          {["ONGOING", "COMPLETED", "HIATUS", "CANCELLED", "UNKNOWN"].map(status => <option key={status} value={status}>{statusLabel(status)}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-5">
        <Button type="submit">Search catalog</Button><Button variant="outline" asChild><Link href="/novels">Clear filters</Link></Button>
        <p className="ml-auto self-center text-sm text-muted-foreground">{novels.length} {novels.length === 1 ? "title" : "titles"}</p>
      </div>
    </form>

    {featured && !filters.q && !filters.genre && !filters.tag && !filters.status && <section aria-labelledby="staff-picks-heading">
      <div className="mb-4 flex items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-wider text-primary">Curated by the team</p><h2 id="staff-picks-heading" className="text-2xl font-bold">Staff picks</h2></div></div>
      <div className="grid gap-5 md:grid-cols-2">
        {staffPicks.slice(0, 4).map(item => <Link href={`/novels/${item.slug}`} key={item.id} className="group">
          <Card className="h-full overflow-hidden transition-transform group-hover:-translate-y-1 group-hover:shadow-lg">
            <div className="relative aspect-[16/7] bg-muted"><NovelCover src={item.thumbnail} alt="" sizes="(max-width: 768px) 100vw, 50vw" /></div>
            <CardHeader><Badge className="w-fit">Staff pick</Badge><CardTitle>{item.title}</CardTitle></CardHeader>
            <CardContent><p className="line-clamp-3 text-sm text-muted-foreground">{item.staffPick?.note || item.richText.text}</p></CardContent>
          </Card>
        </Link>)}
      </div>
    </section>}

    <section aria-labelledby="catalog-results-heading">
      <h2 id="catalog-results-heading" className="mb-5 text-2xl font-bold">{filters.q || filters.genre || filters.tag || filters.status ? "Search results" : "All novels"}</h2>
      {novels.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {novels.map(item => <Link href={`/novels/${item.slug}`} key={item.id} className="group">
          <Card className="h-full overflow-hidden transition-transform group-hover:-translate-y-1 group-hover:shadow-lg">
            <div className="relative aspect-[16/9] bg-muted">
              <NovelCover src={item.thumbnail} alt="" sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw" />
              {item.staffPick && <Badge className="absolute left-3 top-3">Staff pick</Badge>}
              {item.nextUnlockAt && <Badge variant="secondary" className="absolute right-3 top-3">Early access</Badge>}
            </div>
            <CardHeader className="pb-2"><CardTitle className="line-clamp-2">{item.title}</CardTitle>
              {item.originalTitle && <p className="line-clamp-1 text-sm text-muted-foreground">{item.originalTitle}</p>}
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="line-clamp-3 text-sm text-muted-foreground">{item.richText.text}</p>
              <div className="flex flex-wrap gap-1.5">{item.genres.slice(0, 3).map(term => <Badge variant="secondary" key={term.slug}>{term.label}</Badge>)}{item.tags.slice(0, 3).map(term => <Badge variant="outline" key={term.slug}>{term.label}</Badge>)}</div>
              <p className="text-sm">Translation: {statusLabel(item.translationStatus)} · {item.publicChapterCount} public chapters</p>
              <p className="text-xs text-muted-foreground">{item.totalChapterCount === null ? "Known total not provided" : item.totalChapterCount === 0 ? "Known total: 0 chapters" : `${item.publicChapterCount} of ${item.totalChapterCount} known chapters public`}{item.publicProgress !== null && ` · ${item.publicProgress}%`}</p>
              {item.ratingAverage !== null && <p className="text-sm">★ {item.ratingAverage.toFixed(1)} <span className="text-muted-foreground">({item.ratingCount} public ratings)</span></p>}
              {item.nextUnlockAt && <p className="text-xs text-muted-foreground">Next public unlock <time dateTime={item.nextUnlockAt}>{new Date(item.nextUnlockAt).toUTCString()}</time></p>}
              {item.warnings.length > 0 && <p className="text-xs text-amber-800 dark:text-amber-200">Content notes: {item.warnings.map(term => term.label).join(", ")}</p>}
            </CardContent>
          </Card>
        </Link>)}
      </div> : <div className="rounded-2xl border border-dashed p-10 text-center"><h3 className="font-semibold">No matching titles</h3><p className="mt-2 text-sm text-muted-foreground">Try another title, creator, genre, tag, or status.</p></div>}
    </section>
  </div>;
}
