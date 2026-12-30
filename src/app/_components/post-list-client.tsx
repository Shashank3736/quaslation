"use client"

import React, { useState, useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { ToastAction } from "@/components/ui/toast"
import { useToast } from "@/components/ui/use-toast"
import { action as getLatestPosts } from "./actions"
import Link from "next/link"
import { AlertCircle } from "lucide-react"
import { DISCORD_INVITE_URL } from "@/lib/config"
import { ReleaseCard } from "./release-card"

type LatestPosts = Awaited<ReturnType<typeof getLatestPosts>>
type ChapterDetail = LatestPosts[number]

interface PostListClientProps {
  initialChapters: LatestPosts
  premium: boolean
}

export function PostListClient({ initialChapters, premium }: PostListClientProps) {
  const [chapters, setChapters] = useState<LatestPosts>(initialChapters)
  const [loading, setLoading] = useState(false)
  const [more, setMore] = useState(initialChapters.length >= 10)
  const [error, setError] = useState<string | null>(null)
  const { toast } = useToast()
  const mainDivRef = useRef<HTMLDivElement | null>(null)

  const removeDuplicateKeys = useCallback((items: ChapterDetail[]): ChapterDetail[] => {
    const seenKeys = new Set<string>()
    return items.filter(item => {
      const key = item.slug
      if (seenKeys.has(key)) {
        return false
      } else {
        seenKeys.add(key)
        return true
      }
    })
  }, [])

  const fetchLatestPosts = useCallback(async (skip: number) => {
    setLoading(true)
    setError(null)
    try {
      const data = await getLatestPosts({ skip, premium })
      if (data.length < 10) {
        setMore(false)
      }
      if (skip > 0) {
        setChapters(chaps => {
          const updatedChapters = removeDuplicateKeys(chaps.concat(data))
          if (updatedChapters.length !== chaps.length + data.length) {
            toast({
              title: "New Content available",
              description: `Wow! it seems like new webnovel chapter is available for ${premium ? "early access" : "free"}. Refresh the page to see new ${premium ? "early access" : "free"} chapter at the top.`,
              action: <ToastAction altText="Refresh" onClick={() => window.location.reload()}>Reload</ToastAction>
            })
          }
          return updatedChapters
        })
      } else {
        setChapters(data)
        mainDivRef.current?.scrollIntoView({ behavior: "smooth" })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred')
      toast({
        title: "Error",
        description: "Failed to fetch latest posts. Please try again later.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [premium, toast, removeDuplicateKeys])

  const loadMore = useCallback(() => {
    fetchLatestPosts(chapters.length)
  }, [fetchLatestPosts, chapters.length])

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-6 dark:border-[#302E3A] dark:bg-[#1B1A22]">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-[#B24A3B] dark:text-[#FFB4A9]" aria-hidden="true" />
          <div>
            <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">
              Couldn&apos;t load chapters
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
              Something went wrong. Join our{" "}
              <a
                href={DISCORD_INVITE_URL}
                className="font-semibold text-[#3F52CE] underline underline-offset-4 dark:text-[#9FB0FF]"
                target="_blank"
                rel="noopener noreferrer"
              >
                Discord server<span className="sr-only"> (opens in new tab)</span>
              </a>{" "}
              and report it, please.
            </p>
          </div>
        </div>
        <Button variant="editorialOutline" onClick={() => fetchLatestPosts(0)}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8" ref={mainDivRef} role="feed" aria-busy={loading} aria-live="polite">
      <h2 className="sr-only">{premium ? "Early access" : "Latest"} Webnovel Chapters</h2>

      {chapters.length === 0 ? (
        <div className="rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-8 text-center dark:border-[#34323F] dark:bg-[#1B1A22]">
          <p className="font-[family-name:var(--font-newsreader)] text-xl font-medium">
            {premium ? "No early-access chapters right now" : "No public releases yet"}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
            {premium
              ? "New early-access chapters will appear here as they become available."
              : "New translations and chapter releases will appear here once they are published."}
          </p>
          <Link
            href="/novels"
            className="mt-5 inline-flex items-center gap-1 rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]"
          >
            Browse the catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
          {chapters.map((chapter) => (
            <ReleaseCard key={`${chapter.novel.slug}:${chapter.slug}`} chapter={chapter} premium={premium} />
          ))}
        </div>
      )}

      {chapters.length > 0 && (
        more ? (
          <div className="flex justify-center">
            <Button
              variant="editorialOutline"
              className="min-w-44"
              disabled={loading}
              onClick={loadMore}
              aria-label={loading ? "Loading more chapters" : "Load more chapters"}
            >
              {loading ? "Loading chapters…" : "Load more chapters"}
            </Button>
          </div>
        ) : (
          <p className="text-center text-sm text-[#746D7D] dark:text-[#A8A3B5]">
            You&apos;re all caught up.
          </p>
        )
      )}
    </div>
  )
}
