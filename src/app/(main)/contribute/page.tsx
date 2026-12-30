import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getWorkspaceProfile } from "@/lib/auth/server";
import { assignedNovels, workQueue } from "@/lib/db/team";

type Work = Awaited<ReturnType<typeof workQueue>>[number];

function workLink(item: Work) {
  const actions = {
    IN_REVIEW: "In review", CHANGES_REQUESTED: "Changes requested", DRAFT: "Open draft",
    APPROVED: "Start correction", IMPORTED: "Start correction",
  };
  return <Link key={item.id} href={`/contribute/${item.novelId}/${item.id}`} prefetch={false}
    className="flex flex-wrap justify-between gap-2 border-t py-3 hover:underline">
    <span>{item.serial} · {item.title}</span>
    <span className="font-semibold">{item.role === "EDITOR" ? "Read submission" : actions[item.state]} →</span>
  </Link>;
}

export default async function ContributorPage() {
  const actor = await getWorkspaceProfile("contributor");
  if (!actor) redirect("/user-profile");
  const [novels, queue] = await Promise.all([assignedNovels(actor.id), workQueue(actor.id)]);
  return <section className="my-8 space-y-6">
    <h1 className="text-3xl font-bold">Your assignments</h1>
    {novels.map(n => {
      const editing = n.role === "EDITOR";
      const work = queue.filter(item => item.novelId === n.id && item.role === n.role);
      const active = work.filter(item => item.state !== "APPROVED" && item.state !== "IMPORTED");
      const past = work.filter(item => item.state === "APPROVED" || item.state === "IMPORTED");
      return <Card key={n.id + n.role} className="space-y-3 p-5" accent={editing ? "purple" : "cyan"}>
        <p className="text-sm font-bold uppercase tracking-wider">{editing ? "Review requests" : "Translation drafts"}</p>
        <h2 className="text-xl font-bold">{n.title}</h2>
        {!active.length && <p className="text-muted-foreground">{editing ? "No reviews waiting." : "No open drafts."}</p>}
        {active.map(workLink)}
        {past.length > 0 && <details>
          <summary className="cursor-pointer py-2 font-semibold">Approved and published chapters ({past.length})</summary>
          {past.map(workLink)}
        </details>}
      </Card>;
    })}
  </section>;
}
