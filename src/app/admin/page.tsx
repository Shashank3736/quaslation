import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireAdminProfile } from "@/lib/auth/server";
import { releaseMonitor } from "./chapters/server";
import { QueueRefresh } from "./chapters/queue-refresh";
import { getNovelList } from "@/lib/db/query";

export default async function AdminPage() {
  await requireAdminProfile();
  const [novels, { pending, issues }] = await Promise.all([getNovelList(), releaseMonitor()]);
  const late = pending.filter(row => row.late).length;
  return <div className="space-y-6">
    <QueueRefresh />
    <div className="border-b border-[#E7E0D6] pb-6 dark:border-[#272531]">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
      <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Publishing workspace</h1>
    </div>
    {(late > 0 || issues.length > 0) && <p role="alert" className="rounded-[5px] border border-[#E8B8B0] bg-[#FFF2F0] p-4 text-sm text-[#7D2B20] dark:border-[#5B2C2C] dark:bg-[#2A1717] dark:text-[#FFC5BF]">
      {late > 0 ? "A release or unlock is over four minutes late. " : "A delivery needs attention. "}
      <Link className="font-semibold underline underline-offset-4" href="/admin/chapters">Check the release queue</Link>
    </p>}
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link href="/admin/novel/create">Create novel</Link></Button>
      <Button variant="outline" asChild><Link href="/admin/team">Invite a teammate</Link></Button>
      <Button variant="outline" asChild><Link href="/admin/providers">Translation providers</Link></Button>
    </div>
    <Card className="p-5">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Manage chapters</h2>
      {!novels.length && <p className="mt-3 text-sm text-[#655F6D] dark:text-[#AAA5B7]">Create a novel to start adding chapters.</p>}
      <div className="mt-4 border-t border-[#E7E0D6] dark:border-[#272531]">
        {novels.map(n => <Link className="flex items-center justify-between gap-3 border-b border-[#E7E0D6] py-3.5 text-sm font-medium transition-colors hover:text-[#3F52CE] dark:border-[#272531] dark:hover:text-[#A9B9FF]" href={`/admin/chapters/${n.id}`} key={n.id}>{n.title}<span aria-hidden="true">→</span></Link>)}
      </div>
    </Card>
  </div>;
}
