import { getReleases } from "@/lib/db/query"
import { PostListClient } from "./post-list-client"

interface PostListServerProps {
  premium?: boolean
}

export async function PostListServer({ premium = false }: PostListServerProps) {
  const initialChapters = await getReleases({ skip: 0, premium })

  return (
    <PostListClient
      initialChapters={initialChapters}
      premium={premium}
    />
  )
}
