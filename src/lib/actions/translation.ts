"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth/server";
import { translateSource, saveGlossaryTerm, deleteGlossaryTerm } from "@/lib/db/translation";
import { TeamError } from "@/lib/db/team";

const positive = z.coerce.number().int().positive().max(2147483647);

export async function translateDraft(form: FormData) {
  const actor = await getCurrentProfile();
  if (!actor) return { error: "Sign in again." };
  const parsed = z.object({
    novelId: positive, providerId: positive, source: z.string().max(200000),
    sourceLanguage: z.string().trim().min(1).max(80),
    targetLanguage: z.string().trim().min(1).max(80),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the source text, provider and languages." };
  try {
    const result = await translateSource({ ...parsed.data, actor: actor.id });
    return { ...result };
  } catch (error) {
    return { error: error instanceof TeamError ? error.message : "Translation failed. The draft is unchanged." };
  }
}

export async function saveGlossary(_: unknown, form: FormData) {
  const actor = await getCurrentProfile();
  if (!actor) return { error: "Sign in again." };
  const parsed = z.object({
    novelId: positive, chapterId: positive, sourceTerm: z.string().trim().min(1).max(300),
    preferredTranslation: z.string().trim().min(1).max(300), note: z.string().max(1000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the glossary fields." };
  try {
    await saveGlossaryTerm({ ...parsed.data, actor: actor.id });
    revalidatePath("/contribute/" + parsed.data.novelId + "/" + parsed.data.chapterId);
    revalidatePath("/admin/chapters/edit/" + parsed.data.chapterId);
    return { success: true as const };
  } catch (error) {
    return { error: error instanceof TeamError ? error.message : "Could not save this glossary term." };
  }
}

export async function removeGlossary(form: FormData) {
  const actor = await getCurrentProfile();
  if (!actor) return;
  const parsed = z.object({ novelId: positive, chapterId: positive, id: positive }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  try {
    await deleteGlossaryTerm(actor.id, parsed.data.novelId, parsed.data.id);
    revalidatePath("/contribute/" + parsed.data.novelId + "/" + parsed.data.chapterId);
    revalidatePath("/admin/chapters/edit/" + parsed.data.chapterId);
  } catch { /* The refreshed workspace reports revoked access. */ }
}
