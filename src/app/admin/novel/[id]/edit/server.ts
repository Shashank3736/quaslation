import "server-only";

import { db } from "@/lib/db";

export type Novel = Awaited<ReturnType<typeof getNovel>>

export const getNovel = async(id: number) => {
  const data = await db.query.novel.findFirst({
    where: (novelTable, { eq }) => eq(novelTable.id, id),
    columns: {
      title: true,
      thumbnail: true,
      id: true,
      slug: true,
      originalTitle: true,
      alternateTitles: true,
      originalLanguage: true,
      workType: true,
      releaseYear: true,
      originalStatus: true,
      translationStatus: true,
      totalChapterCount: true,
    },
    with: {
      richText: {
        columns: {
          id: true,
          markdown: true,
        }
      },
      terms: { with: { term: true } },
      credits: { orderBy: (credit, { asc }) => asc(credit.sortOrder) },
      sources: { orderBy: (source, { asc }) => asc(source.sortOrder) },
      staffPick: true,
    }
  });

  if(!data) throw Error("Not Found!")
  return data;
}
