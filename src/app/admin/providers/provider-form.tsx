"use client";

import { useActionState } from "react";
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
  return <form action={action} className="grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="id" value={initial.id} />
    <label>Name<input required minLength={2} maxLength={100} name="name" defaultValue={initial.name} className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Adapter<select name="kind" defaultValue={initial.kind} className="mt-1 w-full rounded-md border bg-background p-2">
      <option value="GEMINI">Gemini</option><option value="GRADIO">Gradio</option>
      <option value="OPENAI_COMPATIBLE">OpenAI compatible</option><option value="CUSTOM">Custom chat completion</option>
    </select></label>
    <label>Endpoint or Gradio Space<input name="endpoint" maxLength={2048} defaultValue={initial.endpoint ?? ""} placeholder="https://… or owner/space" className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Model<input name="model" maxLength={200} defaultValue={initial.model ?? ""} placeholder="Model name" className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Server credential setting<input name="credentialEnv" maxLength={100} defaultValue={initial.credentialEnv ?? ""} placeholder="GEMINI_API_KEY or TRANSLATION_PROVIDER_*" className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Requests per translator per UTC day<input required type="number" min={1} max={10000} name="dailyRequestsPerTranslator" defaultValue={initial.dailyRequestsPerTranslator} className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Total input characters per UTC day<input required type="number" min={1} max={100000000} name="dailyCharacters" defaultValue={initial.dailyCharacters} className="mt-1 w-full rounded-md border bg-background p-2" /></label>
    <label>Status<select name="enabled" defaultValue={String(initial.enabled)} className="mt-1 w-full rounded-md border bg-background p-2"><option value="true">Enabled</option><option value="false">Paused</option></select></label>
    {result?.error && <p role="alert" className="sm:col-span-2">{result.error}</p>}
    {result?.success && <p role="status" className="sm:col-span-2">{result.success}</p>}
    <Button disabled={pending} className="sm:col-span-2">{pending ? "Saving…" : add ? "Add provider" : "Save provider settings"}</Button>
  </form>;
}
