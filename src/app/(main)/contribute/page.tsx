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
    className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E0D6] py-3.5 text-sm transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:border-[#272531] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">
    <span className="min-w-0"><span className="tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">{item.serial}</span> · {item.title}</span>
    <span className="shrink-0 font-semibold text-[#3F52CE] dark:text-[#9FB0FF]">{item.role === "EDITOR" ? "Read submission" : actions[item.state]} →</span>
  </Link>;
}

export default async function ContributorPage() {
  const actor = await getWorkspaceProfile("contributor");
  if (!actor) redirect("/user-profile");
  const [novels, queue] = await Promise.all([assignedNovels(actor.id), workQueue(actor.id)]);
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Team workspace</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.4rem] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[3rem]">Your assignments</h1>
        <p className="mt-3 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base">Review requests and translation drafts assigned to you.</p>
      </div>
      {!novels.length && <div className="mt-8 rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-8 text-center text-sm text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
        No assignments yet.
      </div>}
      <div className="mt-8 flex flex-col gap-6">
        {novels.map(n => {
          const editing = n.role === "EDITOR";
          const work = queue.filter(item => item.novelId === n.id && item.role === n.role);
          const active = work.filter(item => item.state !== "APPROVED" && item.state !== "IMPORTED");
          const past = work.filter(item => item.state === "APPROVED" || item.state === "IMPORTED");
          return <Card key={n.id + n.role} className="p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">{editing ? "Review requests" : "Translation drafts"}</p>
            <h2 className="mt-2 font-[family-name:var(--font-newsreader)] text-2xl font-semibold">{n.title}</h2>
            {!active.length && <p className="mt-4 text-sm text-[#655F6D] dark:text-[#AAA5B7]">{editing ? "No reviews waiting." : "No open drafts."}</p>}
            <div className="mt-4 border-t border-[#E7E0D6] dark:border-[#272531]">{active.map(workLink)}</div>
            {past.length > 0 && <details className="mt-4">
              <summary className="cursor-pointer list-none text-sm font-semibold underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">Approved and published chapters ({past.length})</summary>
              <div className="mt-2">{past.map(workLink)}</div>
            </details>}
          </Card>;
        })}
      </div>
    </div>
  );
}
