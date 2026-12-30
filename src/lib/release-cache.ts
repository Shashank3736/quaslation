import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { CACHE_TAGS } from "./cache";

export function refreshRelease(novelSlug: string, slugs: string[]) {
  const tags = [CACHE_TAGS.chapter.all, CACHE_TAGS.chapter.admin, CACHE_TAGS.chapter.updatePublish,
    CACHE_TAGS.chapter.updateFree, CACHE_TAGS.releases.all, CACHE_TAGS.releases.free,
    CACHE_TAGS.releases.premium, CACHE_TAGS.novel.all, `novel:update:${novelSlug}`];
  for (const slug of slugs) {
    tags.push(`chapter:update:${slug}`, `chapter:update:content:${slug}`);
    revalidatePath(`/novels/${novelSlug}/${slug}`);
  }
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  for (const path of ["/", "/home", "/novels/sitemap.xml", "/novels", `/novels/${novelSlug}`, `/novels/${novelSlug}/rss.xml`,
    "/rss.xml", "/chapters/sitemap.xml", "/notifications", "/admin/chapters"]) revalidatePath(path);
}
