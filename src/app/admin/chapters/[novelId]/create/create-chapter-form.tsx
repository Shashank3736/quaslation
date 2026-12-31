"use client";

import { getLatestChapter } from '@/lib/db/query';
import { useRouter } from "next/navigation";
import React, { useState } from 'react'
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
import { toast } from '@/components/ui/use-toast';
import { createChapter } from './actions';
import AutoResizeTextarea from '@/components/auto-resize-textarea';
import { markdownToHtml } from '@/lib/utils';

export const createChapterFormSchema = z.object({
  title: z.string().trim().min(1).max(500),
  sourceText: z.string().max(200000).default(""),
  sourceRef: z.string().max(2000).optional(),
  serial: z.coerce.number<number>(),
  number: z.coerce.number<number>(),
  volume: z.coerce.number<number>(),
  content: z.string().max(200000).default("")
}).refine(values => values.content.trim() || values.sourceText.trim(), {
  message: "Enter source text or a translation.", path: ["content"],
})

export const CreateChapterForm = ({ previousChapter, novelId }:{ previousChapter: Awaited<ReturnType<typeof getLatestChapter>>, novelId: number }) => {
  const router = useRouter();
  const form = useForm<z.input<typeof createChapterFormSchema>, unknown, z.infer<typeof createChapterFormSchema>>({
    resolver: zodResolver(createChapterFormSchema),
    defaultValues: {
      sourceText: "",
      content: "",
      serial: previousChapter ? previousChapter.serial+1:1,
      number: previousChapter ? previousChapter.number+1:1,
      volume: previousChapter?.volume
    }
  })
  
  const [submiting, setSubmiting] = useState(false);
  const [preview, setPreview] = useState("");

  const onSubmit = async (values: z.infer<typeof createChapterFormSchema>) => {
    setSubmiting(true);
    try {
      const id = await createChapter(novelId, values)
      router.push(`/admin/chapters/edit/${id}`)
    } catch (error) {
      toast({
        description: `${error}` || "Something went wrong.",
        variant: "destructive"
      });
    }
    setSubmiting(false);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl>
                <Input placeholder='Title of Chapter' {...field} />
              </FormControl>
              <FormDescription>This is the title of chapter.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField control={form.control} name="sourceText" render={({ field }) => (
          <FormItem>
            <FormLabel>Source text · private</FormLabel>
            <FormControl><AutoResizeTextarea placeholder="Paste source text. You can translate it after saving this draft." {...field} /></FormControl>
            <FormDescription>Use the chapter workspace to translate with an approved provider and the novel glossary.</FormDescription>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="sourceRef" render={({ field }) => (
          <FormItem>
            <FormLabel>Source reference · private</FormLabel>
            <FormControl><Input placeholder="Source chapter URL or reference" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="content"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Translation draft</FormLabel>
                <FormControl>
                  <AutoResizeTextarea
                    placeholder='Write markdown here...'
                    {...field}
                    onChange={(e) => {
                      field.onChange(e)
                      markdownToHtml(e.target.value)
                      .then(data => setPreview(data));
                    }}
                  />
                </FormControl>
                <FormDescription>Write markdown.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="overflow-y-auto">
            <h3 className="font-semibold mb-2">Preview</h3>
            <article 
              className="prose max-w-none rounded-[4px] border border-[#E4DDD3] p-4 text-sm dark:border-[#302E3A] dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: preview }}
            />
          </div>
        </div>
        <FormField
          control={form.control}
          name="serial"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Serial</FormLabel>
              <FormControl>
                <Input placeholder='Chapter position' {...field} />
              </FormControl>
              <FormDescription>Must be unique for the novel and used in deciding navigation.</FormDescription>
              <FormMessage />
            </FormItem>
          )} 
        />
        <FormField
          control={form.control}
          name="number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Chapter</FormLabel>
              <FormControl>
                <Input placeholder='Write chapter number' {...field} />
              </FormControl>
              <FormDescription>Unique for volume.</FormDescription>
              <FormMessage />
            </FormItem>
          )} 
        />
        <FormField
          control={form.control}
          name="volume"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Volume</FormLabel>
              <FormControl>
                <Input placeholder='Volume number' {...field} />
              </FormControl>
              <FormDescription>Volume number of the novel.</FormDescription>
              <FormMessage />
            </FormItem>
          )} 
        />
        
        <Button type="submit" variant="primary" disabled={submiting}>Create draft</Button>
      </form>
    </Form>
  )
}
