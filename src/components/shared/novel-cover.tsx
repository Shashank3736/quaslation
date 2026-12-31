"use client";

import Image from "next/image";
import { useState } from "react";
import { SITE_LOGO } from "@/lib/brand.mjs";

const FALLBACK_COVER = "/dummy/NoImageFound_light_400x600.png";

export function NovelCover({ src, alt, className = "object-cover", sizes = "100vw", fallback = "default", showFallbackLabel = true }: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  sizes?: string;
  fallback?: "default" | "brand";
  showFallbackLabel?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const candidate = src || FALLBACK_COVER;
  const displaySrc = failedSrc === candidate ? FALLBACK_COVER : candidate;
  const unavailable = !src || failedSrc === src;

  if (fallback === "brand" && unavailable) {
    return <div aria-hidden="true" className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#EDF4FF] via-[#F6F3EC] to-[#EEF0FF] p-3 text-center dark:from-[#1A2238] dark:via-[#1B1A22] dark:to-[#1F2440]">
      <Image src={SITE_LOGO} alt="" width={64} height={64} className="size-9 object-contain opacity-90 sm:size-12" />
      {showFallbackLabel && <span className="hidden font-[family-name:var(--font-newsreader)] text-xs font-medium tracking-[-0.01em] text-[#4F5F9E] dark:text-[#A8B7F2] sm:block">Quaslation</span>}
    </div>;
  }

  return <Image unoptimized fill src={displaySrc} alt={alt} sizes={sizes}
    className={className} onError={() => setFailedSrc(candidate)} />;
}
