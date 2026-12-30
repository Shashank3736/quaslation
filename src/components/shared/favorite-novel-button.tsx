"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setNovelFavorite } from "@/lib/actions/community";

export function FavoriteNovelButton({ novelId, slug, favorite }: { novelId: number; slug: string; favorite: boolean }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <Button type="button" variant={favorite ? "outline" : "secondary"} disabled={pending}
    aria-pressed={favorite} onClick={() => startTransition(async () => {
      const result = await setNovelFavorite({ novelId, slug, favorite: !favorite });
      if (result.success) router.refresh();
    })}>
    <Bookmark className="mr-2 h-4 w-4" />{favorite ? "Favorited" : "Add to favorites"}
  </Button>;
}
