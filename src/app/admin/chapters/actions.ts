"use server";

import { requireAdminProfile } from "@/lib/auth/server";
import { unlockChapter } from "@/lib/db/releases";
import { refreshPending } from "@/lib/db/deliveries";
import { refreshRelease } from "@/lib/release-cache";
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { notificationDelivery as delivery } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";

export async function freeChapter(novelId: number, chapterId: number) {
  const actor = await requireAdminProfile();
  if (process.env.V4_PAUSE_RELEASES === "1") throw new Error("Publishing is paused.");
  await unlockChapter(actor.id, { novelId, chapterId });
  await refreshPending(refreshRelease, novelId);
}

export async function resolveDiscord(data: FormData) {
  await requireAdminProfile();
  const id = Number(data.get("id"));
  const action = data.get("result");
  if (!Number.isSafeInteger(id) || (action !== "confirmed" && action !== "retry")) return;
  await db.update(delivery).set(action === "confirmed"
    ? { status: "CONFIRMED", confirmedAt: new Date(), detail: "Verified by administrator" }
    : { status: "PENDING", nextAttempt: new Date(), detail: "Retry authorized by administrator" })
    .where(and(eq(delivery.id, id), eq(delivery.channel, "DISCORD"), eq(delivery.status, "UNCERTAIN")));
  revalidatePath("/admin/chapters");
}

export async function revalidate(slug: string) {
  await requireAdminProfile();
  updateTag(`chapter:update:${slug}`);
}
