"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveProvider } from "./actions";

type Values = {
  id: number;
  name: string;
  kind: "GEMINI" | "GRADIO" | "OPENAI_COMPATIBLE" | "CUSTOM";
  endpoint: string | null;
  model: string | null;
  credentialEnv: string | null;
  dailyRequestsPerTranslator: number;
  dailyCharacters: number;
  enabled: boolean;
};

export function ProviderForm({ initial, add = false }: { initial: Values; add?: boolean }) {
  const [result, action, pending] = useActionState(saveProvider, null);
  const [kind, setKind] = useState(initial.kind);
  const [credential, setCredential] = useState(initial.kind === "GEMINI" ? "GEMINI_API_KEY" : initial.credentialEnv ?? "");

  function changeAdapter(next: Values["kind"]) {
    setKind(next);
    setCredential(next === "GEMINI" ? "GEMINI_API_KEY" : "");
  }

  return <form action={action} className="grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="id" value={initial.id} />
    <label>Name<input required minLength={2} maxLength={100} name="name" defaultValue={initial.name} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Adapter<select name="kind" value={kind}
      onChange={event => changeAdapter(event.target.value as Values["kind"])} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]">
      <option value="GEMINI">Gemini</option><option value="GRADIO">Gradio</option>
      <option value="OPENAI_COMPATIBLE">OpenAI compatible</option><option value="CUSTOM">Custom chat completion</option>
    </select></label>
    <label>Endpoint or Gradio Space<input name="endpoint" maxLength={2048} defaultValue={initial.endpoint ?? ""} placeholder="https://… or owner/space" className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Model<input name="model" maxLength={200} defaultValue={initial.model ?? ""} placeholder="Model name" className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Server credential setting<input name="credentialEnv" maxLength={100} value={credential}
      readOnly={kind === "GEMINI"} onChange={event => setCredential(event.target.value)}
      placeholder="TRANSLATION_PROVIDER_* (optional)" className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Requests per translator per UTC day<input required type="number" min={1} max={10000} name="dailyRequestsPerTranslator" defaultValue={initial.dailyRequestsPerTranslator} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Total input characters per UTC day<input required type="number" min={1} max={100000000} name="dailyCharacters" defaultValue={initial.dailyCharacters} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
    <label>Status<select name="enabled" defaultValue={String(initial.enabled)} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]"><option value="true">Enabled</option><option value="false">Paused</option></select></label>
    {result?.error && <p role="alert" className="sm:col-span-2">{result.error}</p>}
    {result?.success && <p role="status" className="sm:col-span-2">{result.success}</p>}
    <Button disabled={pending} className="sm:col-span-2">{pending ? "Saving…" : add ? "Add provider" : "Save provider settings"}</Button>
  </form>;
}
