'use client'

import { useFormContext } from "react-hook-form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NovelCatalogInput, workStatuses } from "@/lib/novel-catalog-input";

export function CatalogFields() {
  const form = useFormContext<NovelCatalogInput>();
  const textField = (name: keyof NovelCatalogInput, label: string, placeholder: string, description?: string) => (
    <FormField key={name} control={form.control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <FormControl><Input {...field} value={String(field.value ?? "")} placeholder={placeholder} /></FormControl>
        {description && <FormDescription>{description}</FormDescription>}
        <FormMessage />
      </FormItem>
    )} />
  );
  const listField = (name: keyof NovelCatalogInput, label: string, placeholder: string, description: string) => (
    <FormField key={name} control={form.control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <FormControl><Textarea {...field} value={String(field.value ?? "")} rows={3} placeholder={placeholder} /></FormControl>
        <FormDescription>{description}</FormDescription>
        <FormMessage />
      </FormItem>
    )} />
  );

  return <section className="space-y-5 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22]" aria-labelledby="catalog-metadata-heading">
    <div>
      <h2 id="catalog-metadata-heading" className="text-xl font-semibold">Catalog details</h2>
      <p className="text-sm text-muted-foreground">Use one item per line. Leave unknown values blank; an unknown chapter total stays distinct from zero.</p>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      {textField("originalTitle", "Original title", "Title in the original language")}
      {textField("originalLanguage", "Original language", "Japanese, Korean, Chinese…")}
      {textField("workType", "Work type", "Web novel, light novel…")}
      {textField("releaseYear", "Original release year", "Unknown", "Leave blank if it is not verified.")}
      {textField("totalChapterCount", "Known total chapters", "Unknown", "Enter 0 only when zero is confirmed.")}
      <FormField control={form.control} name="originalStatus" render={({ field }) => <FormItem>
        <FormLabel>Original status</FormLabel><FormControl><select {...field} className="h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]">
          {workStatuses.map(status => <option key={status} value={status}>{status === "UNKNOWN" ? "Unknown" : status[0] + status.slice(1).toLowerCase()}</option>)}
        </select></FormControl><FormMessage />
      </FormItem>} />
      <FormField control={form.control} name="translationStatus" render={({ field }) => <FormItem>
        <FormLabel>Translation status</FormLabel><FormControl><select {...field} className="h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]">
          {workStatuses.map(status => <option key={status} value={status}>{status === "UNKNOWN" ? "Unknown" : status[0] + status.slice(1).toLowerCase()}</option>)}
        </select></FormControl><FormMessage />
      </FormItem>} />
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      {listField("alternateTitles", "Alternate titles", "Another title\nA romanized title", "These titles are searchable.")}
      {listField("credits", "Credits", "Author | Name\nIllustrator | Name", "Use “Role | Name” on each line.")}
      {listField("sources", "Source links", "Original work | https://…", "Use “Label | URL” on each line.")}
      {listField("genres", "Genres", "Fantasy\nRomance", "Genres group novels for catalog filters and recommendations.")}
      {listField("tags", "Tags", "Academy\nSlow life", "Use descriptive, consistent terms.")}
      {listField("warnings", "Content warnings", "Violence\nMature themes", "Shown clearly on the public novel page.")}
    </div>
    <FormField control={form.control} name="staffPick" render={({ field }) => <FormItem className="flex items-center gap-3 rounded-[4px] border border-[#E4DDD3] p-3 dark:border-[#302E3A]">
      <FormControl><input type="checkbox" checked={field.value} onChange={field.onChange} onBlur={field.onBlur} ref={field.ref} name={field.name} className="h-4 w-4" /></FormControl>
      <div><FormLabel>Feature as a staff pick</FormLabel><FormDescription>Featured novels lead discovery when a reader has few signals.</FormDescription></div>
      <FormMessage />
    </FormItem>} />
    {form.watch("staffPick") && <div className="grid gap-4 md:grid-cols-2">
      {textField("staffPickNote", "Staff pick note", "A short reason to recommend this title")}
      {textField("staffPickOrder", "Staff pick order", "0", "Lower numbers appear first.")}
    </div>}
  </section>;
}
