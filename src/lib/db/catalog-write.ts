import "server-only";
import { db } from "@/lib/db";
import { catalogTerm, novelCredit, novelSource, novelTerm, staffPick } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { normalizeNovelCatalogInput, NovelCatalogInput } from "@/lib/novel-catalog-input";

type CatalogWriter = Pick<typeof db, "insert" | "delete" | "select">;

export async function syncNovelCatalog(writer: CatalogWriter, novelId: number, raw: NovelCatalogInput, actorId: string | null) {
  const values = normalizeNovelCatalogInput(raw);
  await writer.delete(novelTerm).where(eq(novelTerm.novelId, novelId));
  await writer.delete(novelCredit).where(eq(novelCredit.novelId, novelId));
  await writer.delete(novelSource).where(eq(novelSource.novelId, novelId));

  if (values.credits.length) await writer.insert(novelCredit).values(values.credits.map(credit => ({ novelId, ...credit })));
  if (values.sources.length) await writer.insert(novelSource).values(values.sources.map(source => ({ novelId, ...source })));

  for (const item of values.terms) {
    const [inserted] = await writer.insert(catalogTerm).values(item)
      .onConflictDoNothing({ target: [catalogTerm.kind, catalogTerm.slug] })
      .returning({ id: catalogTerm.id });
    const [existing] = inserted ? [inserted] : await writer.select({ id: catalogTerm.id }).from(catalogTerm)
      .where(and(eq(catalogTerm.kind, item.kind), eq(catalogTerm.slug, item.slug))).limit(1);
    if (!existing) throw new Error(`Could not save catalog term: ${item.label}`);
    await writer.insert(novelTerm).values({ novelId, termId: existing.id }).onConflictDoNothing();
  }

  if (values.staffPick) {
    await writer.insert(staffPick).values({ novelId, addedBy: actorId, note: values.staffPickNote, displayOrder: values.staffPickOrder })
      .onConflictDoUpdate({ target: staffPick.novelId, set: { addedBy: actorId, note: values.staffPickNote, displayOrder: values.staffPickOrder, updatedAt: new Date() } });
  } else {
    await writer.delete(staffPick).where(eq(staffPick.novelId, novelId));
  }

  return values;
}
