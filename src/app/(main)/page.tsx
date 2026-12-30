import { ContinueReading } from "@/components/reader/library";
import { getCurrentProfile } from "@/lib/auth/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NovelCover } from "@/components/shared/novel-cover";
import { RecommendedNovels } from "@/components/shared/recommended-novels";
import { getCachedCatalogNovels } from "@/lib/db/catalog";
import { MoveRightIcon } from "lucide-react";
import Link from "next/link";

export default async function MainPage() {
  const owner = (await getCurrentProfile())?.id ?? null;
  const catalog = (await getCachedCatalogNovels()).filter(book => book.publicChapterCount > 0);
  const picks = catalog.filter(item => item.staffPick)
    .sort((a, b) => (a.staffPick?.displayOrder ?? 0) - (b.staffPick?.displayOrder ?? 0));
  const featured = picks[0] ?? catalog[0];

  return <div className="flex-1">
    <section className="relative isolate min-h-[60vh] overflow-hidden bg-slate-950 text-white">
      {featured && <NovelCover src={featured.thumbnail} alt="" sizes="100vw" className="-z-20 scale-105 object-cover opacity-30 blur-[2px]" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/90 to-indigo-950/50" />
      <div className="container relative grid items-center gap-10 px-4 py-16 md:grid-cols-[minmax(0,1fr)_auto] md:px-6 md:py-24">
        <div className="min-w-0 max-w-3xl">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-cyan-200">Stories beyond the familiar</p>
          <h1 className="text-[clamp(2rem,6vw,4.5rem)] leading-tight font-bold tracking-tight">Welcome to Quaslation</h1>
          <p className="mt-6 max-w-2xl text-lg text-slate-200 md:text-xl">Discover fan-translated web novels from across Asia, with editorial reading, free chapter unlocks, and a community that loves the source material.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" className="bg-white text-slate-950 hover:bg-slate-100" asChild><Link href="/novels">Browse the catalog <MoveRightIcon className="ml-2 h-5 w-5" /></Link></Button>
            {featured && <Button size="lg" variant="outline" className="border-white/50 bg-white/10 text-white hover:bg-white/20" asChild><Link href={`/novels/${featured.slug}`}>{featured.staffPick ? "Read the staff pick" : "Explore this novel"}</Link></Button>}
          </div>
        </div>
        {featured && <Link href={`/novels/${featured.slug}`} className="group hidden w-[min(30vw,18rem)] justify-self-center md:block" aria-label={`${featured.staffPick ? "Staff pick" : "Featured novel"}: ${featured.title}`}>
          <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/30 shadow-2xl transition-transform group-hover:-translate-y-1">
            <NovelCover src={featured.thumbnail} alt={`Cover art for ${featured.title}`} sizes="(max-width: 1024px) 256px, 288px" />
            {featured.staffPick && <Badge className="absolute left-3 top-3">Staff pick</Badge>}
          </div>
          <h2 className="mt-4 text-xl font-semibold">{featured.title}</h2>
          {featured.staffPick?.note && <p className="mt-1 line-clamp-2 text-sm text-slate-200">{featured.staffPick.note}</p>}
        </Link>}
      </div>
    </section>

    <div className="container px-4 md:px-6"><ContinueReading key={owner} owner={owner} /><RecommendedNovels title="Discover something new" /></div>

    <section className="py-16">
      <div className="container px-4 md:px-6">
        <div className="mb-12 text-center">
          <h2 className="mb-4 text-3xl font-bold text-gradient-indigo-violet">Read deeply, discover easily</h2>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground">Find stories through careful translations, a welcoming reader community, and a release schedule you can follow.</p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card className="glass transition-shadow duration-300 hover:shadow-lg"><CardHeader><CardTitle className="text-gradient-indigo-violet">Editorial reading</CardTitle><CardDescription>Set up a comfortable reading view and stay with the story.</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Choose your typeface, adjust spacing and pick up at your last paragraph.</p></CardContent></Card>
          <Card className="glass transition-shadow duration-300 hover:shadow-lg"><CardHeader><CardTitle className="text-gradient-indigo-violet">Regular releases</CardTitle><CardDescription>Know what is available and when early access unlocks.</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Follow a novel and get updates as new chapters reach readers.</p></CardContent></Card>
          <Card className="glass transition-shadow duration-300 hover:shadow-lg"><CardHeader><CardTitle className="text-gradient-indigo-violet">A reader community</CardTitle><CardDescription>Share thoughts with clear chapter context and spoiler controls.</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Join discussions, leave reviews, and manage your public profile.</p></CardContent></Card>
        </div>
      </div>
    </section>

    <section className="w-full py-12 md:py-20">
      <div className="container flex flex-col items-center justify-between gap-6 px-4 text-center sm:flex-row sm:text-left md:px-6">
        <div><h2 className="text-3xl font-bold tracking-tight">Latest releases</h2><p className="mt-2 text-muted-foreground">See recent public chapters and early access titles.</p></div>
        <Button variant="primary" asChild><Link href="/home">View latest releases <MoveRightIcon className="ml-2 h-4 w-4" /></Link></Button>
      </div>
    </section>
  </div>;
}
