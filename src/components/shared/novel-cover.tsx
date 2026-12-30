'use client'

import Image from "next/image";
import { useState } from "react";

const FALLBACK_COVER = "/dummy/NoImageFound_light_400x600.png";

export function NovelCover({ src, alt, className = "object-cover", sizes = "100vw" }: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  sizes?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const candidate = src || FALLBACK_COVER;
  const displaySrc = failedSrc === candidate ? FALLBACK_COVER : candidate;
  return <Image unoptimized fill src={displaySrc} alt={alt} sizes={sizes}
    className={className} onError={() => setFailedSrc(candidate)} />;
}
