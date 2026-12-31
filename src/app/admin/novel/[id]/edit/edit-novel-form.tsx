'use client'

import { useState } from 'react'
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { toast } from '@/components/ui/use-toast'
import Link from 'next/link'
import { markdownToHtml } from '@/lib/utils'
import AutoResizeTextarea from '@/components/auto-resize-textarea'
import { Novel } from './server'
import { updateNovel } from './actions'
import { CatalogFields } from '../../catalog-fields'
import { NovelCatalogInput, novelFormSchema } from '@/lib/novel-catalog-input'


function catalogDefaults(data: Novel): NovelCatalogInput {
  const byKind = (kind: string) => data.terms.filter(({ term }) => term.kind === kind).map(({ term }) => term.label).join("\n");
  return {
    originalTitle: data.originalTitle ?? "",
    alternateTitles: data.alternateTitles.join("\n"),
    originalLanguage: data.originalLanguage ?? "",
    workType: data.workType ?? "",
    releaseYear: data.releaseYear?.toString() ?? "",
    originalStatus: data.originalStatus,
    translationStatus: data.translationStatus,
    totalChapterCount: data.totalChapterCount?.toString() ?? "",
    credits: data.credits.map(item => `${item.role} | ${item.name}`).join("\n"),
    sources: data.sources.map(item => `${item.label} | ${item.url}`).join("\n"),
    genres: byKind("GENRE"),
    tags: byKind("TAG"),
    warnings: byKind("WARNING"),
    staffPick: !!data.staffPick,
    staffPickOrder: data.staffPick?.displayOrder.toString() ?? "0",
    staffPickNote: data.staffPick?.note ?? "",
  };
}

export default function EditNovelForm({ data, html }:{ data: Novel, html: string }) {
  const [preview, setPreview] = useState(html);
  const [submitting, setSubmitting] = useState(false)
  
  const form = useForm<z.infer<typeof novelFormSchema>>({
    resolver: zodResolver(novelFormSchema),
    defaultValues: {
      title: data.title,
      description: data.richText.markdown,
      thumbnail: data.thumbnail || "",
      ...catalogDefaults(data),
    }
  })
  
  const onSubmit = async (values: z.infer<typeof novelFormSchema>) => {
    setSubmitting(true)
    const newNovelData = await updateNovel(values, data);
    if (newNovelData.message === "ok") {
      toast({
        description: `Updated novel with name: ${values.title}`,
        action: <Link href={`/novels/${data.slug}`}>Check here!</Link>,
        variant: "success"
      })
    } else {
      toast({
        description: `Something feels wrong with the novel.`,
        variant: "destructive"
      })
    }
    setSubmitting(false)
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl>
                <Input placeholder="Cool new novel..." {...field} />
              </FormControl>
              <FormDescription>Title of novel.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="thumbnail"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Image</FormLabel>
              <FormControl>
                <Input required={false} placeholder="Url of novel thumbnail" {...field} />
              </FormControl>
              <FormDescription>Image of novel taken from supabase.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className='grid grid-cols-2 space-x-2'>
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <AutoResizeTextarea 
                    placeholder="Novel description." 
                    {...field} 
                    onChange={(e) => {
                      field.onChange(e)
                      markdownToHtml(e.target.value).then(data => setPreview(data))
                    }}
                  />
                </FormControl>
                <FormDescription>Write summary of novel in markdown.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="overflow-y-auto">
            <h3 className="font-semibold mb-2">Preview:</h3>
            <article 
              className="prose max-w-none rounded-[4px] border border-[#E4DDD3] p-2 prose-sm dark:border-[#302E3A] dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: preview }}
            />
          </div>
        </div>
        <CatalogFields />
        <Button type="submit" variant="primary" disabled={submitting}>Submit</Button>
      </form>
    </Form>
  )
}
