import { z } from "zod";

export const workStatuses = ["UNKNOWN", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"] as const;

export const novelCatalogInputSchema = z.object({
  originalTitle: z.string().max(300),
  alternateTitles: z.string().max(4000),
  originalLanguage: z.string().max(80),
  workType: z.string().max(80),
  releaseYear: z.string().max(4),
  originalStatus: z.enum(workStatuses),
  translationStatus: z.enum(workStatuses),
  totalChapterCount: z.string().max(8),
  credits: z.string().max(4000),
  sources: z.string().max(4000),
  genres: z.string().max(2000),
  tags: z.string().max(3000),
  warnings: z.string().max(2000),
  staffPick: z.boolean(),
  staffPickOrder: z.string().max(5),
  staffPickNote: z.string().max(500),
});

export const novelFormSchema = novelCatalogInputSchema.extend({
  title: z.string().trim().min(2),
  description: z.string().min(2),
  thumbnail: z.url({ protocol: /^https?$/ }).or(z.literal("")).or(z.string().regex(/^\/(?![\/\\])/)),
});

export type NovelCatalogInput = z.infer<typeof novelCatalogInputSchema>;

export const emptyNovelCatalogInput: NovelCatalogInput = {
  originalTitle: "",
  alternateTitles: "",
  originalLanguage: "",
  workType: "",
  releaseYear: "",
  originalStatus: "UNKNOWN",
  translationStatus: "UNKNOWN",
  totalChapterCount: "",
  credits: "",
  sources: "",
  genres: "",
  tags: "",
  warnings: "",
  staffPick: false,
  staffPickOrder: "0",
  staffPickNote: "",
};

function splitLines(value: string) {
  return [...new Set(value.split(/\r?\n/).map(item => item.trim()).filter(Boolean))];
}

function safeCount(value: string, label: string, max: number) {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > max) {
    throw new Error(`${label} must be a whole number between 0 and ${max}.`);
  }
  return number;
}

function normalizedTerm(label: string) {
  return label.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export function normalizeNovelCatalogInput(raw: NovelCatalogInput) {
  const values = novelCatalogInputSchema.parse(raw);
  const releaseYear = safeCount(values.releaseYear, "Release year", new Date().getUTCFullYear() + 5);
  if (releaseYear === 0) throw new Error("Release year must be after year 0.");
  const totalChapterCount = safeCount(values.totalChapterCount, "Known chapter total", 1_000_000);
  const staffPickOrder = safeCount(values.staffPickOrder, "Staff pick order", 10_000) ?? 0;
  const terms = (kind: "GENRE" | "TAG" | "WARNING", text: string) => splitLines(text)
    .map(label => ({ kind, label: label.slice(0, 80), slug: normalizedTerm(label) }))
    .filter(term => term.slug.length > 0);

  const credits = splitLines(values.credits).map((line, sortOrder) => {
    const [rawRole, ...rawName] = line.split("|");
    const role = rawRole?.trim().slice(0, 80) ?? "";
    const name = rawName.join("|").trim().slice(0, 200);
    if (!role || !name) throw new Error(`Credit line ${sortOrder + 1} must use “Role | Name”.`);
    return { role, name, sortOrder };
  });

  const sources = splitLines(values.sources).map((line, sortOrder) => {
    const [rawLabel, ...rawUrl] = line.split("|");
    const label = rawLabel?.trim().slice(0, 120) ?? "";
    const urlText = rawUrl.join("|").trim();
    if (!label || !urlText) throw new Error(`Source line ${sortOrder + 1} must use “Label | URL”.`);
    let url: URL;
    try { url = new URL(urlText); } catch { throw new Error(`Source line ${sortOrder + 1} must contain a valid URL.`); }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      throw new Error(`Source line ${sortOrder + 1} must use a public HTTP or HTTPS URL.`);
    }
    return { label, url: url.toString(), sortOrder };
  });

  const alternateTitles = splitLines(values.alternateTitles).map(title => title.slice(0, 300));
  const dedupeTerms = (items: ReturnType<typeof terms>) => [...new Map(items.map(item => [item.slug, item])).values()];

  return {
    originalTitle: values.originalTitle.trim() || null,
    alternateTitles,
    originalLanguage: values.originalLanguage.trim() || null,
    workType: values.workType.trim() || null,
    releaseYear,
    originalStatus: values.originalStatus,
    translationStatus: values.translationStatus,
    totalChapterCount,
    credits,
    sources,
    terms: [
      ...dedupeTerms(terms("GENRE", values.genres)),
      ...dedupeTerms(terms("TAG", values.tags)),
      ...dedupeTerms(terms("WARNING", values.warnings)),
    ],
    staffPick: values.staffPick,
    staffPickOrder,
    staffPickNote: values.staffPickNote.trim() || null,
  };
}
