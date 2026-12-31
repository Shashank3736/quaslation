import "server-only";
import { randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { and, eq, gte, sql } from "drizzle-orm";
import { Client as GradioClient } from "@gradio/client";
import { db } from ".";
import { novelGlossary, translationProvider, translationUsage } from "./schema";
import { permissions, type Tx } from "./revisions";
import { TeamError } from "./team";

// Matches the translation_usage_characters constraint on TranslationUsage.
const MAX_INPUT_CHARS = 200000;
const REQUEST_TIMEOUT_MS = 90000;

function publicAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a !== 0 && a !== 10 && a !== 127 && a < 224 &&
      !(a === 100 && b >= 64 && b <= 127) &&
      !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && (b === 0 || b === 168)) &&
      !(a === 198 && (b === 18 || b === 19 || b === 51)) &&
      !(a === 203 && b === 0);
  }
  if (isIP(address) === 6) {
    const value = address.toLowerCase();
    return value.startsWith("2") || value.startsWith("3");
  }
  return false;
}

export async function validateProviderEndpoint(value: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new TeamError("Enter a full HTTPS endpoint."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new TeamError("Provider endpoints must use HTTPS without embedded credentials.");
  if (isIP(url.hostname)) {
    if (!publicAddress(url.hostname)) throw new TeamError("Private and local provider addresses are blocked.");
    return url.toString();
  }
  let addresses;
  try { addresses = await lookup(url.hostname, { all: true, verbatim: true }); }
  catch { throw new TeamError("Provider host could not be resolved."); }
  if (!addresses.length || addresses.some(row => !publicAddress(row.address)))
    throw new TeamError("Provider host must resolve only to public addresses.");
  return url.toString();
}

type Provider = typeof translationProvider.$inferSelect;

async function reserve(tx: Tx, actor: string, novelId: number, providerId: number,
  source: string, sourceLanguage: string, targetLanguage: string) {
  const rights = await permissions(tx, actor, novelId);
  if (!rights.write) throw new TeamError("Translator access is required.");
  const [provider] = await tx.select().from(translationProvider)
    .where(and(eq(translationProvider.id, providerId), eq(translationProvider.enabled, true)))
    .for("update");
  if (!provider) throw new TeamError("That provider is unavailable.");
  const providerSecret = requiredSecret(provider);
  if (provider.kind === "GEMINI" && !providerSecret)
    throw new TeamError("Configure a server-side Gemini API key.");
  if (provider.kind === "GRADIO") {
    const endpoint = provider.endpoint?.trim() || "";
    if (provider.credentialEnv && !process.env[provider.credentialEnv]?.startsWith("hf_"))
      throw new TeamError("Gradio credentials must be Hugging Face tokens.");
    if (endpoint.startsWith("https://")) await validateProviderEndpoint(endpoint);
    else if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(endpoint))
      throw new TeamError("Use a Gradio Space in owner/name format or a public HTTPS endpoint.");
  }
  if (provider.kind === "OPENAI_COMPATIBLE" || provider.kind === "CUSTOM")
    await validateProviderEndpoint(provider.endpoint?.trim() ||
      (provider.kind === "OPENAI_COMPATIBLE" ? "https://api.openai.com/v1/chat/completions" : ""));
  if (!source || source.length > MAX_INPUT_CHARS)
    throw new TeamError("Enter source text up to 200,000 characters.");
  const text = prompt(source, sourceLanguage, targetLanguage, await glossaryFor(tx, novelId));
  const inputCharacters = Array.from(text).length;
  if (inputCharacters > MAX_INPUT_CHARS)
    throw new TeamError("The source, glossary and instructions exceed 200,000 characters. Shorten the source or glossary.");
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const [usage] = await tx.select({
    characters: sql.raw('coalesce(sum("TranslationUsage"."inputCharacters"), 0)::int').mapWith(Number),
  }).from(translationUsage).where(and(eq(translationUsage.providerId, providerId),
    gte(translationUsage.createdAt, start)));
  // Use a parameterized query for the contributor count to keep its value out of SQL text.
  const mineRows = await tx.select({ count: sql.raw("count(*)::int").mapWith(Number) })
    .from(translationUsage).where(and(eq(translationUsage.providerId, providerId),
      eq(translationUsage.contributorId, actor), gte(translationUsage.createdAt, start)));
  if ((mineRows[0]?.count ?? 0) >= provider.dailyRequestsPerTranslator)
    throw new TeamError("Your daily request limit for this provider has been reached.");
  if ((usage?.characters ?? 0) + inputCharacters > provider.dailyCharacters)
    throw new TeamError("This provider has reached its daily character limit.");
  const requestId = randomUUID();
  await tx.insert(translationUsage).values({
    requestId, providerId, contributorId: actor, novelId, inputCharacters,
  });
  return { provider, requestId, text };
}

async function glossaryFor(tx: Tx, novelId: number) {
  return tx.select({ sourceTerm: novelGlossary.sourceTerm,
    preferredTranslation: novelGlossary.preferredTranslation, note: novelGlossary.note })
    .from(novelGlossary).where(eq(novelGlossary.novelId, novelId))
    .orderBy(novelGlossary.sourceTerm).limit(300);
}

function prompt(source: string, sourceLanguage: string, targetLanguage: string, glossary: Awaited<ReturnType<typeof glossaryFor>>) {
  const terms = glossary.length ? "\nPreferred glossary terms\n" +
    glossary.map(term => "- " + term.sourceTerm + " → " + term.preferredTranslation +
      (term.note ? " (" + term.note + ")" : "")).join("\n") : "";
  return "Translate the source from " + sourceLanguage + " to " + targetLanguage +
    ". Return only the translated text, preserving paragraph breaks and Markdown structure. " +
    "Follow the preferred glossary terms where they occur." + terms + "\n\nSource:\n" + source;
}

function requiredSecret(provider: Provider) {
  if (!provider.credentialEnv) return undefined;
  if (provider.credentialEnv !== "GEMINI_API_KEY" &&
      !/^TRANSLATION_PROVIDER_[A-Z0-9_]{1,80}$/.test(provider.credentialEnv))
    throw new TeamError("This provider uses an unsupported credential setting.");
  const secret = process.env[provider.credentialEnv];
  if (!secret) throw new TeamError("The provider credential is not configured on the server.");
  return secret;
}

async function raceTimeout<T>(work: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TeamError("Provider request timed out. Your draft is unchanged.")), REQUEST_TIMEOUT_MS);
      }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

async function generate(provider: Provider, text: string, sourceLanguage: string, targetLanguage: string) {
  const key = requiredSecret(provider);
  const model = provider.model?.trim() || (provider.kind === "GEMINI" ? "gemini-3.8-flash" : "");
  if (provider.kind === "GEMINI") {
    if (!key) throw new TeamError("Configure a server-side Gemini API key.");
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) + ":generateContent", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }] }),
    });
    if (!response.ok) throw new TeamError("Gemini returned HTTP " + response.status + ".");
    const payload: unknown = await response.json();
    const parts = (payload as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] })
      .candidates?.[0]?.content?.parts ?? [];
    const output = parts.map(part => typeof part.text === "string" ? part.text : "").join("").trim();
    if (!output) throw new TeamError("Gemini returned no translation.");
    return output;
  }
  if (provider.kind === "GRADIO") {
    const space = provider.endpoint?.trim();
    if (!space) throw new TeamError("Configure a Gradio Space or HTTPS endpoint.");
    if (space.startsWith("https://")) await validateProviderEndpoint(space);
    else if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(space))
      throw new TeamError("Use a Gradio Space in owner/name format or a public HTTPS endpoint.");
    if (key && !key.startsWith("hf_")) throw new TeamError("Gradio credentials must be Hugging Face tokens.");
    const client = await raceTimeout(GradioClient.connect(space, key ? { token: key as `hf_${string}` } : {}));
    const result = await raceTimeout(client.predict("/translate_text", {
      text, source_lang: sourceLanguage, target_lang: targetLanguage,
    }));
    const translated = Array.isArray(result.data) ? result.data.map(String).join("") : "";
    if (!translated.trim()) throw new TeamError("The provider returned no translation.");
    return translated.trim();
  }
  if (provider.kind !== "OPENAI_COMPATIBLE" && provider.kind !== "CUSTOM")
    throw new TeamError("Unsupported translation provider.");
  const endpoint = await validateProviderEndpoint(provider.endpoint?.trim() ||
    "https://api.openai.com/v1/chat/completions");
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: "Bearer " + key } : {}) },
    body: JSON.stringify({ model, messages: [{ role: "user", content: text }] }),
  });
  if (!response.ok) throw new TeamError("Provider returned HTTP " + response.status + ".");
  const payload: unknown = await response.json();
  const result = (payload as { choices?: { message?: { content?: unknown } }[] })
    .choices?.[0]?.message?.content;
  if (typeof result !== "string" || !result.trim()) throw new TeamError("The provider returned no translation.");
  return result.trim();
}

export async function translateSource(input: {
  actor: string; novelId: number; providerId: number; source: string;
  sourceLanguage: string; targetLanguage: string;
}) {
  if (process.env.V4_REHEARSAL_MODE === "1") throw new TeamError("External translations are paused for rehearsal.");
  const source = input.source.trim();
  const sourceLanguage = input.sourceLanguage.trim().slice(0, 80);
  const targetLanguage = input.targetLanguage.trim().slice(0, 80);
  if (!sourceLanguage || !targetLanguage || sourceLanguage === targetLanguage)
    throw new TeamError("Choose two different languages.");
  const reservation = await db.transaction(tx =>
    reserve(tx, input.actor, input.novelId, input.providerId, source, sourceLanguage, targetLanguage));
  try {
    const translatedText = await generate(reservation.provider, reservation.text, sourceLanguage, targetLanguage);
    await db.update(translationUsage).set({ state: "SUCCEEDED", completedAt: new Date() })
      .where(eq(translationUsage.requestId, reservation.requestId));
    return { translatedText, requestId: reservation.requestId };
  } catch (error) {
    await db.update(translationUsage).set({ state: "FAILED", completedAt: new Date() })
      .where(eq(translationUsage.requestId, reservation.requestId));
    if (error instanceof TeamError) throw error;
    console.error("Translation provider request failed", { requestId: reservation.requestId,
      providerId: reservation.provider.id, novelId: input.novelId });
    throw new TeamError("Translation failed. The draft is unchanged.");
  }
}

export async function saveGlossaryTerm(input: {
  actor: string; novelId: number; sourceTerm: string; preferredTranslation: string; note?: string;
}) {
  const sourceTerm = input.sourceTerm.trim();
  const preferredTranslation = input.preferredTranslation.trim();
  const note = input.note?.trim() || null;
  if (!sourceTerm || sourceTerm.length > 300 || !preferredTranslation || preferredTranslation.length > 300 ||
      (note && note.length > 1000)) throw new TeamError("Check the glossary term, translation and note.");
  await db.transaction(async tx => {
    const rights = await permissions(tx, input.actor, input.novelId);
    if (!rights.write && !rights.review) throw new TeamError("Novel workspace access is required.");
    await tx.insert(novelGlossary).values({ novelId: input.novelId, sourceTerm,
      preferredTranslation, note, updatedBy: input.actor, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [novelGlossary.novelId, novelGlossary.sourceTerm],
        set: { preferredTranslation, note, updatedBy: input.actor, updatedAt: new Date() } });
  });
}

export async function deleteGlossaryTerm(actor: string, novelId: number, id: number) {
  await db.transaction(async tx => {
    const rights = await permissions(tx, actor, novelId);
    if (!rights.write && !rights.review) throw new TeamError("Novel workspace access is required.");
    await tx.delete(novelGlossary).where(and(eq(novelGlossary.id, id), eq(novelGlossary.novelId, novelId)));
  });
}

export async function translationUsageToday() {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return db.select({
    id: translationProvider.id, name: translationProvider.name,
    requests: sql.raw('count("TranslationUsage"."requestId")::int').mapWith(Number),
    characters: sql.raw('coalesce(sum("TranslationUsage"."inputCharacters"),0)::int').mapWith(Number),
    failed: sql.raw('count(*) filter (where "TranslationUsage"."state" = \'FAILED\')::int').mapWith(Number),
    reserved: sql.raw('count(*) filter (where "TranslationUsage"."state" = \'RESERVED\')::int').mapWith(Number),
  }).from(translationProvider).leftJoin(translationUsage, and(eq(translationUsage.providerId, translationProvider.id),
    gte(translationUsage.createdAt, start)))
    .groupBy(translationProvider.id).orderBy(translationProvider.name);
}
