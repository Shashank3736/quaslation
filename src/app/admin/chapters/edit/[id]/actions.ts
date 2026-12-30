"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth/server";
import { CACHE_TAGS } from "@/lib/cache";
import { TeamError } from "@/lib/db/team";
import {
  reviewRevision, RevisionConflict, saveRevision, selectRevision,
} from "@/lib/db/revisions";

import { releaseRevision, scheduleRevision } from "@/lib/db/releases";
import { refreshPending } from "@/lib/db/deliveries";
import { refreshRelease } from "@/lib/release-cache";

const id = z.coerce.number().int().positive().max(2147483647);
const command = z.object({
  chapterId: id, novelId: id, revisionId: id, version: id,
  intent: z.enum(["save", "submit", "approve", "changes", "select", "release", "schedule", "cancel"]),
});

export async function revisionAction(_: unknown, form: FormData) {
  const actor = await getCurrentProfile();
  if (!actor) return { error: "Please sign in again." };
  const parsed = command.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Invalid revision. Reload this page." };
  const { chapterId, novelId, revisionId, version, intent } = parsed.data;
  const target = { novelId, chapterId };
  const expected = { revisionId, version };
  let message: string;
  try {
    switch (intent) {
      case "save":
      case "submit": {
        const input = z.object({
          title: z.string().trim().min(1).max(500), markdown: z.string().max(200000),
          sourceText: z.string().max(200000), sourceRef: z.string().trim().max(2000).transform(s => s || null),
        }).safeParse(Object.fromEntries(form));
        if (!input.success) return { error: "Check the title, source reference and translation length." };
        await saveRevision(actor.id, target, expected, input.data, intent === "submit");
        message = intent === "submit" ? "Submitted for review." : "Draft saved.";
        break;
      }
      case "approve":
      case "changes": {
        const note = z.string().max(4000).parse(form.get("note") ?? "");
        await reviewRevision(actor.id, target, expected, intent === "approve", note);
        message = intent === "approve" ? "Revision approved." : "Changes requested.";
        break;
      }
      case "select":
        await selectRevision(actor.id, target, expected, id.nullable().parse(form.get("previous")));
        message = "Release selection updated.";
        break;
      case "schedule":
      case "cancel": {
        const time = String(form.get("schedule") ?? "");
        const date = intent === "cancel" ? null : new Date(time + "Z");
        if (date && (!Number.isFinite(date.getTime()) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)))
          return { error: "Enter a release time in UTC." };
        await scheduleRevision(actor.id, target, expected, date, Number(form.get("days")));
        message = date ? "Schedule saved. Due chapters are checked every minute." : "Schedule cancelled.";
        break;
      }
      case "release": {
        if (process.env.V4_PAUSE_RELEASES === "1") return { error: "Publishing is paused." };
        const { released, correction } = await releaseRevision(actor.id, target, expected,
          form.has("days") ? Number(form.get("days")) : undefined);
        await refreshPending(refreshRelease, novelId);
        message = correction ? "Live correction applied." : released.length > 1
          ? `Published ${released.length} chapters in order.` : "Chapter published.";
      }
    }
  } catch (error) {
    if (error instanceof RevisionConflict) return { error: error.message, conflict: error.current };
    if (error instanceof TeamError) return { error: error.message };
    console.error("Revision operation failed", { chapterId, revisionId, intent });
    return { error: "Could not complete this action. Reload to check the latest revision." };
  }
  updateTag(CACHE_TAGS.chapter.admin);
  revalidatePath("/contribute");
  revalidatePath(`/contribute/${novelId}/${chapterId}`);
  revalidatePath(`/admin/chapters/edit/${chapterId}`);
  revalidatePath(`/admin/chapters/${novelId}`);
  revalidatePath("/admin/chapters");
  if (actor.role !== "ADMIN" && (intent === "approve" || intent === "changes")) redirect("/contribute");
  return { message };
}
