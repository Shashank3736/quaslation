import { InviteDecision, InviteForm } from "@/components/auth/team-forms";
import { Card } from "@/components/ui/card";
import { requireAdminProfile } from "@/lib/auth/server";
import { teamOverview } from "@/lib/db/team";

export default async function TeamPage() {
  await requireAdminProfile();
  const [novels, invitations] = await teamOverview();
  const now = new Date();
  return <div className="mx-auto max-w-4xl space-y-6">
    <h1 className="text-3xl font-bold">Team access</h1>
    <Card className="space-y-4 p-5" accent="purple">
      <h2 className="text-xl font-bold">Invite a teammate</h2>
      <p className="text-sm">Invitations appear in the verified reader’s profile for seven days. Each novel role covers all current and future volumes.</p>
      <InviteForm novels={novels} />
    </Card>
    <h2 className="text-xl font-bold">Assignments and history</h2>
    {!invitations.length && <p>No invitations yet.</p>}
    <ul className="divide-y divide-border">
      {invitations.map(({ invite: i, title }) => {
        const status = i.revokedAt ? "Revoked" : i.acceptedAt ? (i.acceptedBy ? "Active" : "Account deleted")
          : i.expiresAt <= now ? "Expired" : "Pending";
        const date = i.revokedAt ?? i.acceptedAt ?? i.expiresAt;
        return <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 space-y-1 break-words">
            <p className="font-bold">{i.email}</p>
            <p><span className="capitalize">{i.role.toLowerCase()}</span> · {title ?? "All discussions"}</p>
            <p className="text-sm text-muted-foreground">{status} · {status === "Pending" ? "Expires " : ""}{date.toISOString().slice(0, 10)}</p>
          </div>
          {["Active", "Pending"].includes(status) && <InviteDecision id={i.id} revoke />}
        </li>;
      })}
    </ul>
  </div>;
}
