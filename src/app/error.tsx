"use client";

import Link from "next/link";
import { ExternalLink, Home, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DISCORD_INVITE_URL } from "@/lib/config";

export default function ErrorPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FBF8F3] px-4 py-12 font-[family-name:var(--font-manrope)] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]">
      <div className="w-full max-w-md rounded-[6px] border border-[#E4DDD3] bg-white p-6 text-center dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-8">
        <AlertCircle className="mx-auto size-10 text-[#B24A3B] dark:text-[#FFB4A9]" aria-hidden="true" />
        <h1 className="mt-4 font-[family-name:var(--font-newsreader)] text-3xl font-medium leading-tight tracking-[-0.03em]">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
          We hit an unexpected error. Please help us improve by reporting it on our Discord server, or return to the home page.
        </p>
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button asChild className="gap-2">
            <Link href={DISCORD_INVITE_URL} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" aria-hidden="true" />Join Discord</Link>
          </Button>
          <Button variant="outline" asChild className="gap-2">
            <Link href="/home"><Home className="size-4" aria-hidden="true" />Go to Home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
