import { InviteDecision, InviteForm } from "@/components/auth/team-forms";
import { Card } from "@/components/ui/card";
import { requireAdminProfile } from "@/lib/auth/server";
import { teamOverview } from "@/lib/db/team";

export default async function TeamPage() {
  await requireAdminProfile();
  const [novels, invitations] = await teamOverview();
  const now = new Date();
  return <div className="mx-auto flex max-w-4xl flex-col gap-6">
    <div className="border-b border-[#E7E0D6] pb-5 dark:border-[#272531]">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
      <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Team access</h1>
    </div>
    <Card className="p-5 sm:p-6">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Invite a teammate</h2>
      <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Invitations appear in the verified reader’s profile for seven days. Each novel role covers all current and future volumes.</p>
      <div className="mt-4"><InviteForm novels={novels} /></div>
    </Card>
    <div>
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Assignments and history</h2>
      {!invitations.length && <p className="mt-3 text-sm text-[#655F6D] dark:text-[#AAA5B7]">No invitations yet.</p>}
      <ul className="mt-3 flex flex-col border-t border-[#E7E0D6] dark:border-[#272531]">
        {invitations.map(({ invite: i, title }) => {
          const status = i.revokedAt ? "Revoked" : i.acceptedAt ? (i.acceptedBy ? "Active" : "Account deleted")
            : i.expiresAt <= now ? "Expired" : "Pending";
          const date = i.revokedAt ?? i.acceptedAt ?? i.expiresAt;
          return <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D6] py-4 dark:border-[#272531]">
            <div className="min-w-0 space-y-1 break-words">
              <p className="text-sm font-semibold">{i.email}</p>
              <p className="text-sm text-[#655F6D] dark:text-[#AAA5B7]"><span className="capitalize">{i.role.toLowerCase()}</span> · {title ?? "All discussions"}</p>
              <p className="text-xs text-[#746D7D] dark:text-[#A8A3B5]">{status} · {status === "Pending" ? "Expires " : ""}{date.toISOString().slice(0, 10)}</p>
            </div>
            {["Active", "Pending"].includes(status) && <InviteDecision id={i.id} revoke />}
          </li>;
        })}
      </ul>
    </div>
  </div>;
}
