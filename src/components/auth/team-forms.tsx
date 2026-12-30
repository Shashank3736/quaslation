"use client";

import { useActionState, useState } from "react";
import { acceptAction, inviteAction, revokeAction } from "@/lib/actions/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function Feedback({ result }: { result: { error?: string; message?: string } | null }) {
  return <p role="status" className={result?.error ? "text-sm text-destructive" : "text-sm"}>
    {result?.error || result?.message}
  </p>;
}

export function InviteForm({ novels }: { novels: { id: number; title: string }[] }) {
  const [role, setRole] = useState("TRANSLATOR");
  const [state, action, pending] = useActionState(inviteAction, null);
  const style = "mt-2 w-full min-w-0 rounded-lg border-2 border-foreground bg-background p-2";
  return <form action={action} className="space-y-4">
    <div className="grid gap-4 md:grid-cols-2">
      <label className="font-semibold">Reader email
        <Input name="email" type="email" required maxLength={254} className="mt-2" placeholder="reader@example.com" />
      </label>
      <label className="font-semibold">Role
        <select name="role" value={role} onChange={e => setRole(e.target.value)} className={style}>
          <option value="TRANSLATOR">Translator</option>
          <option value="EDITOR">Editor</option>
          <option value="MODERATOR">Moderator</option>
        </select>
      </label>
    </div>
    {role === "MODERATOR" ? <p>Moderators can hide and restore comments across the site.</p>
      : <label className="block font-semibold">Novel
          <select name="novelId" required defaultValue="" className={style}>
            <option value="" disabled>Choose a novel</option>
            {novels.map(n => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>
        </label>}
    <Button disabled={pending}>Create invitation</Button>
    <Feedback result={state} />
  </form>;
}

export function InviteDecision({ id, revoke = false }: { id: string; revoke?: boolean }) {
  const [state, action, pending] = useActionState(revoke ? revokeAction : acceptAction, null);
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <Button variant={revoke ? "outline" : "default"} size="sm" disabled={pending}>
      {revoke ? "Revoke" : "Accept invitation"}
    </Button>
    <Feedback result={state} />
  </form>;
}
