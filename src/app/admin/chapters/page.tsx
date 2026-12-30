import { requireAdminProfile } from "@/lib/auth/server";
import { getNovelList } from "@/lib/db/query"
import { db } from "@/lib/db"
import { chapter, chapterRevision, novel } from "@/lib/db/schema"
import { asc, eq } from "drizzle-orm"
import { QueueRefresh } from "./queue-refresh"
import { releaseMonitor } from "./server"
import { resolveDiscord } from "./actions"
import { Button } from "@/components/ui/button"
import Link from "next/link"

const AdminChapters = async () => {
  await requireAdminProfile();
  const { pending, issues } = await releaseMonitor()
  const novels = await getNovelList()
  const queue = await db.select({ id: chapter.id, title: chapterRevision.title,
    number: chapterRevision.number, novel: novel.title }).from(chapterRevision)
    .innerJoin(chapter, eq(chapter.id, chapterRevision.chapterId))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(eq(chapterRevision.state, "IN_REVIEW")).orderBy(asc(chapterRevision.submittedAt))
  return (
    <div className='m-4 flex flex-col space-y-2'>
      <QueueRefresh />
      <h1 className="text-3xl font-bold">Releases</h1>
      <h2 className="pt-4 text-xl font-bold">Release queue ({pending.length})</h2>
      {pending.map(row => {
        const { due, block, late } = row;
        return <Link key={row.id} href={`/admin/chapters/edit/${row.id}`} className="rounded-lg border bg-card p-4">
          <strong>{row.title} · Chapter {row.serial}</strong>
          <p>{row.unlock ? "Public unlock" : "Member release"} · {due.toUTCString()}</p>
          {block && <p className="font-semibold">Waiting · {block}</p>}
          {late && <p role="alert" className="font-bold text-destructive">Over four minutes late. Check the release job.</p>}
        </Link>;
      })}
      {issues.map(row => <div key={row.id} role="alert" className="space-y-2 rounded-lg border-2 border-destructive p-4">
        <p>{row.title} · Chapter {row.serial} · {row.channel} · {row.status}</p>
        <p>{row.detail ?? "Delivery delayed. Check the release job."}</p>
        {row.status === "UNCERTAIN" && <form action={resolveDiscord} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={row.id} />
          <Button name="result" value="confirmed">Verified delivered</Button>
          <Button name="result" value="retry" variant="outline">Verified missing · retry</Button>
        </form>}
      </div>)}
      <h2 className="pt-4 text-xl font-bold">Review requests ({queue.length})</h2>
      {queue.map(row => <Link href={`/admin/chapters/edit/${row.id}`} key={row.id}
        className="rounded-lg border bg-card p-4 hover:underline">
        {row.novel} · {row.title} · r{row.number}
      </Link>)}
      <h2 className="pt-4 text-xl font-bold">Chapters by novel</h2>
      {novels.map(novel => (
        <Link key={novel.id} href={`/admin/chapters/${novel.id}`} className="glass p-4 rounded-lg border border-white/15 hover:bg-accent/50 transition-colors block">
          <span className="font-medium">{novel.title}</span>
        </Link>
      ))}
      <Link href={"/admin/chapters/all"} className="glass p-4 rounded-lg border border-white/15 hover:bg-accent/50 transition-colors block">
        <span className="font-medium">All Chapters</span>
      </Link>
    </div>
  )
}

export default AdminChapters