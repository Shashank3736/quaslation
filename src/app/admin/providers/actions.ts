"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { translationProvider } from "@/lib/db/schema";
import { validateProviderEndpoint } from "@/lib/db/translation";
import { TeamError } from "@/lib/db/team";

const kinds = ["GEMINI", "GRADIO", "OPENAI_COMPATIBLE", "CUSTOM"] as const;
const formSchema = z.object({
  id: z.coerce.number().int().nonnegative(),
  name: z.string().trim().min(2).max(100),
  kind: z.enum(kinds),
  endpoint: z.string().trim().max(2048),
  model: z.string().trim().max(200),
  credentialEnv: z.string().trim().max(100),
  dailyRequestsPerTranslator: z.coerce.number().int().min(1).max(10000),
  dailyCharacters: z.coerce.number().int().min(1).max(100000000),
  enabled: z.enum(["true", "false"]),
});

export async function saveProvider(_: unknown, form: FormData) {
  try { await requireAdminProfile(); }
  catch { return { error: "Administrator access is required." }; }
  const parsed = formSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check provider fields and usage limits." };
  const values = parsed.data;
  try {
    if (values.kind === "GRADIO") {
      if (values.endpoint.startsWith("https://")) await validateProviderEndpoint(values.endpoint);
      else if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(values.endpoint))
        throw new TeamError("Gradio endpoint must be an owner/name Space or public HTTPS URL.");
    } else if (values.kind === "OPENAI_COMPATIBLE" || values.kind === "CUSTOM") {
      await validateProviderEndpoint(values.endpoint ||
        (values.kind === "OPENAI_COMPATIBLE" ? "https://api.openai.com/v1/chat/completions" : ""));
    }
    if (values.credentialEnv && values.credentialEnv !== "GEMINI_API_KEY" &&
        !/^TRANSLATION_PROVIDER_[A-Z0-9_]{1,80}$/.test(values.credentialEnv))
      throw new TeamError("Credential setting must be GEMINI_API_KEY or TRANSLATION_PROVIDER_*.");
    if (values.kind === "GEMINI" && values.credentialEnv !== "GEMINI_API_KEY")
      throw new TeamError("Gemini requires GEMINI_API_KEY.");
    if (values.kind === "GRADIO" && values.credentialEnv === "GEMINI_API_KEY")
      throw new TeamError("Gradio private Spaces use a TRANSLATION_PROVIDER_* Hugging Face token.");
    if (values.kind === "CUSTOM" && !values.endpoint)
      throw new TeamError("A custom provider needs an approved HTTPS endpoint.");
    if ((values.kind === "OPENAI_COMPATIBLE" || values.kind === "CUSTOM") && !values.model)
      throw new TeamError("Enter the model name expected by this endpoint.");
    const config = {
      name: values.name, kind: values.kind, endpoint: values.endpoint || null,
      model: values.model || null, credentialEnv: values.credentialEnv || null,
      dailyRequestsPerTranslator: values.dailyRequestsPerTranslator,
      dailyCharacters: values.dailyCharacters, enabled: values.enabled === "true", updatedAt: new Date(),
    };
    if (values.id) {
      await db.update(translationProvider).set(config).where(eq(translationProvider.id, values.id));
    } else {
      await db.insert(translationProvider).values(config);
    }
  } catch (error) {
    return { error: error instanceof TeamError ? error.message : "Could not save provider settings. Check for a duplicate name." };
  }
  revalidatePath("/admin/providers");
  revalidatePath("/contribute", "layout");
  return { success: "Provider settings saved." };
}
