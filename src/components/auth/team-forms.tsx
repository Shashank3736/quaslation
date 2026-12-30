"use client";

import { useActionState, useState } from "react";
import { acceptAction, inviteAction, revokeAction } from "@/lib/actions/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function Feedback({ result }: { result: { error?: string; message?: string } | null }) {
  return <p role="status" className={result?.error ? "text-sm text-[#B24A3B] dark:text-[#FFB4A9]" : "text-sm text-[#655F6D] dark:text-[#AAA5B7]"}>
    {result?.error || result?.message}
  </p>;
}

export function InviteForm({ novels }: { novels: { id: number; title: string }[] }) {
  const [role, setRole] = useState("TRANSLATOR");
  const [state, action, pending] = useActionState(inviteAction, null);
  const style = "mt-1.5 w-full min-w-0 rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1D1A24] outline-none transition-colors focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25";
  return <form action={action} className="space-y-4">
    <div className="grid gap-4 md:grid-cols-2">
      <label className="text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Reader email
        <Input name="email" type="email" required maxLength={254} className="mt-1.5" placeholder="reader@example.com" />
      </label>
      <label className="text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Role
        <select name="role" value={role} onChange={e => setRole(e.target.value)} className={style}>
          <option value="TRANSLATOR">Translator</option>
          <option value="EDITOR">Editor</option>
          <option value="MODERATOR">Moderator</option>
        </select>
      </label>
    </div>
    {role === "MODERATOR" ? <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Moderators can hide and restore comments across the site.</p>
      : <label className="block text-xs font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">Novel
          <select name="novelId" required defaultValue="" className={style}>
            <option value="" disabled>Choose a novel</option>
            {novels.map(n => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>
        </label>}
    <Button disabled={pending}>{pending ? "Creating…" : "Create invitation"}</Button>
    <Feedback result={state} />
  </form>;
}

export function InviteDecision({ id, revoke = false }: { id: string; revoke?: boolean }) {
  const [state, action, pending] = useActionState(revoke ? revokeAction : acceptAction, null);
  return <form action={action} className="flex flex-col items-start gap-1">
    <input type="hidden" name="id" value={id} />
    <Button variant={revoke ? "outline" : "default"} size="sm" disabled={pending}>
      {revoke ? "Revoke" : "Accept invitation"}
    </Button>
    <Feedback result={state} />
  </form>;
}
