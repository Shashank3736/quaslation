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
    <div className="flex flex-col gap-6">
      <QueueRefresh />
      <div className="border-b border-[#E7E0D6] pb-5 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Releases</h1>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Release queue ({pending.length})</h2>
        {pending.length === 0 && <p className="rounded-[5px] border border-dashed border-[#D8D0C6] p-5 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">No scheduled releases waiting.</p>}
        {pending.map(row => {
          const { due, block, late } = row;
          return <Link key={row.id} href={`/admin/chapters/edit/${row.id}`} className="flex flex-col gap-1 rounded-[5px] border border-[#E4DDD3] bg-white p-4 transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8]">
            <strong className="text-sm font-semibold">{row.title} · Chapter {row.serial}</strong>
            <p className="text-sm text-[#655F6D] dark:text-[#AAA5B7]">{row.unlock ? "Public unlock" : "Member release"} · {due.toUTCString()}</p>
            {block && <p className="text-xs font-semibold text-[#8A5A17] dark:text-[#F3C77B]">Waiting · {block}</p>}
            {late && <p role="alert" className="text-xs font-semibold text-[#B24A3B] dark:text-[#FFB4A9]">Over four minutes late. Check the release job.</p>}
          </Link>;
        })}
        {issues.map(row => <div key={row.id} role="alert" className="flex flex-col gap-2 rounded-[5px] border border-[#E8B8B0] bg-[#FFF2F0] p-4 text-sm text-[#7D2B20] dark:border-[#5B2C2C] dark:bg-[#2A1717] dark:text-[#FFC5BF]">
          <p className="font-semibold">{row.title} · Chapter {row.serial} · {row.channel} · {row.status}</p>
          <p>{row.detail ?? "Delivery delayed. Check the release job."}</p>
          {row.status === "UNCERTAIN" && <form action={resolveDiscord} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={row.id} />
            <Button size="sm" name="result" value="confirmed">Verified delivered</Button>
            <Button size="sm" name="result" value="retry" variant="outline">Verified missing · retry</Button>
          </form>}
        </div>)}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Review requests ({queue.length})</h2>
        {queue.length === 0 && <p className="rounded-[5px] border border-dashed border-[#D8D0C6] p-5 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">No submitted revisions waiting for review.</p>}
        {queue.map(row => <Link href={`/admin/chapters/edit/${row.id}`} key={row.id}
          className="rounded-[5px] border border-[#E4DDD3] bg-white p-4 text-sm font-medium transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8]">
          {row.novel} · {row.title} · r{row.number}
        </Link>)}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Chapters by novel</h2>
        {novels.map(novel => (
          <Link key={novel.id} href={`/admin/chapters/${novel.id}`} className="flex items-center justify-between rounded-[4px] border border-[#E4DDD3] bg-white px-4 py-3 text-sm font-medium transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8]">
            <span>{novel.title}</span><span aria-hidden="true">→</span>
          </Link>
        ))}
        <Link href={"/admin/chapters/all"} className="flex items-center justify-between rounded-[4px] border border-[#E4DDD3] bg-white px-4 py-3 text-sm font-semibold text-[#3F52CE] transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:text-[#9FB0FF] dark:hover:border-[#5B69A8]">
          <span>All Chapters</span><span aria-hidden="true">→</span>
        </Link>
      </section>
    </div>
  )
}

export default AdminChapters
