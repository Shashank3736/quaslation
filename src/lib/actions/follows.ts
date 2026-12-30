"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { novel, novelFollow } from "@/lib/db/schema";
import { CACHE_TAGS } from "@/lib/cache";

export async function setNovelFollow(form: FormData) {
  const novelId = Number(form.get("novelId"));
  const slug = String(form.get("slug") ?? "");
  const intent = form.get("intent");
  if (!Number.isSafeInteger(novelId) || novelId < 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) return;
  if (intent !== "follow" && intent !== "unfollow") return;

  const actor = await getCurrentProfile();
  if (!actor) redirect(`/auth/sign-in?next=${encodeURIComponent(`/novels/${slug}`)}`);

  const [book] = await db.select({ slug: novel.slug }).from(novel)
    .where(and(eq(novel.id, novelId), eq(novel.slug, slug))).limit(1);
  if (!book) return;

  if (intent === "follow") {
    await db.insert(novelFollow).values({ profileId: actor.id, novelId }).onConflictDoNothing();
  } else {
    await db.delete(novelFollow).where(and(
      eq(novelFollow.profileId, actor.id), eq(novelFollow.novelId, novelId),
    ));
  }

  revalidatePath(`/novels/${book.slug}`);
  revalidatePath("/novels");
  updateTag(CACHE_TAGS.catalog.all);
  revalidatePath("/user-profile");
  revalidatePath("/library");
  revalidatePath("/notifications");
}
