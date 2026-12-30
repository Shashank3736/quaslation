import { getPublicNovelSlugs } from "@/lib/db/query";
import { MetadataRoute } from "next";

export default async function sitemap():Promise<MetadataRoute.Sitemap> {
  const base = "https://quaslation.com"
  
  const novels = await getPublicNovelSlugs();
  return novels.map(novel => (
    {
      url: `${base}/novels/${novel.slug}`,
      lastModified: new Date()
    }
  ));
}

export const revalidate = 60;
