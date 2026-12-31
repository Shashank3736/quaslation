'use client'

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
import { toast } from '@/components/ui/use-toast'
import Link from 'next/link'
import { createNovel } from './actions'
import { markdownToHtml } from '@/lib/utils'
import AutoResizeTextarea from '@/components/auto-resize-textarea'
import { CatalogFields } from '../catalog-fields'
import { emptyNovelCatalogInput, novelFormSchema } from '@/lib/novel-catalog-input'


export default function CreateNovelForm() {
  const [preview, setPreview] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const form = useForm<z.infer<typeof novelFormSchema>>({
    resolver: zodResolver(novelFormSchema),
    defaultValues: {
      title: '',
      description: '',
      thumbnail: '',
      ...emptyNovelCatalogInput,
    }
  })

  const onSubmit = async (values: z.infer<typeof novelFormSchema>) => {
    setSubmitting(true)
    const newNovelData = await createNovel(values)
    if (newNovelData.slug) {
      toast({
        description: `New novel with name: ${values.title} is created.`,
        action: <Link href={`/novels/${newNovelData.slug}`}>Check here!</Link>,
        variant: "success"
      })
    } else {
      toast({
        description: `Something feels wrong with the novel.`,
        variant: "destructive"
      })
    }
    if (newNovelData.slug) {
      form.reset()
      setPreview('')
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
              className="prose max-w-none rounded-[4px] border border-[#E4DDD3] p-2 text-sm dark:border-[#302E3A] dark:prose-invert"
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
