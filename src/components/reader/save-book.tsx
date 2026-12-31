import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { libraryEntry, novel } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";

export async function SaveBook({ owner, novelId, saved }: { owner: string; novelId: number; saved?: boolean }) {
  const match = and(eq(libraryEntry.profileId, owner), eq(libraryEntry.novelId, novelId));
  const present = saved ?? !!(await db.select().from(libraryEntry).where(match))[0];
  async function toggle() {
    "use server";
    const actor = await getCurrentProfile();
    if (actor?.id !== owner) return;
    const [book] = await db.select({ slug: novel.slug }).from(novel).where(eq(novel.id, novelId));
    if (!book) return;
    if (present) await db.delete(libraryEntry).where(and(eq(libraryEntry.profileId, actor.id), eq(libraryEntry.novelId, novelId)));
    else await db.insert(libraryEntry).values({ profileId: actor.id, novelId }).onConflictDoNothing();
    revalidatePath("/library");
    revalidatePath(`/novels/${book.slug}`);
  }
  return <form action={toggle}>
    <Button variant="editorialOutline" type="submit">{present ? "Remove from library" : "Save to library"}</Button>
  </form>;
}
