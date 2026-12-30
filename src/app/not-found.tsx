import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_LOGO } from "@/lib/brand.mjs";

export default function NotFound() {
  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-[#FBF8F3] px-4 py-12 font-[family-name:var(--font-manrope)] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]">
      <div className="w-full max-w-md text-center">
        <Image src={SITE_LOGO} alt="" width={56} height={56} className="mx-auto size-12 object-contain" />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-[#3F52CE] dark:text-[#9FB0FF]">404</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-4xl font-medium leading-tight tracking-[-0.03em]">Page not found</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
          The page you are looking for does not exist. Let&apos;s get you back to the stories.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild className="gap-2"><Link href="/"><BookOpen className="size-4" aria-hidden="true" />Browse the catalog</Link></Button>
          <Button variant="outline" asChild><Link href="/home">Latest releases <ArrowRight className="size-4" aria-hidden="true" /></Link></Button>
        </div>
      </div>
    </main>
  );
}
