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
    <h1 className="text-3xl font-bold">Publishing workspace</h1>
    {(late > 0 || issues.length > 0) && <p role="alert" className="rounded-lg border-2 border-destructive p-4">
      {late > 0 ? "A release or unlock is over four minutes late. " : "A delivery needs attention. "}
      <Link className="font-bold underline" href="/admin/chapters">Check the release queue</Link>
    </p>}
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link href="/admin/novel/create">Create novel</Link></Button>
      <Button variant="outline" asChild><Link href="/admin/team">Invite a teammate</Link></Button>
      <Button variant="outline" asChild><Link href="/admin/providers">Translation providers</Link></Button>
    </div>
    <Card accent="cyan" className="space-y-3 p-5">
      <h2 className="text-xl font-bold">Manage chapters</h2>
      {!novels.length && <p>Create a novel to start adding chapters.</p>}
      {novels.map(n => <Link className="block border-t py-3 hover:underline" href={`/admin/chapters/${n.id}`} key={n.id}>{n.title} →</Link>)}
    </Card>
  </div>;
}
