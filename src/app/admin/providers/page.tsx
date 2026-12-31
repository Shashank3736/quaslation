import { requireAdminProfile } from "@/lib/auth/server";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { translationProvider } from "@/lib/db/schema";
import { translationUsageToday } from "@/lib/db/translation";
import { resolveProviderCredential } from "@/lib/provider-credentials.mjs";
import { ProviderForm } from "./provider-form";
import { asc } from "drizzle-orm";

export default async function ProvidersPage() {
  await requireAdminProfile();
  const [providers, usage] = await Promise.all([
    db.select().from(translationProvider).orderBy(asc(translationProvider.name)),
    translationUsageToday(),
  ]);
  const today = new Map(usage.map(row => [row.id, row]));
  return <div className="flex flex-col gap-6">
    <div className="border-b border-[#E7E0D6] pb-5 dark:border-[#272531]">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
      <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Translation providers</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Provider keys stay in server environment variables. Add the setting name here, then configure its value in the deployment.</p>
    </div>
    {!providers.length && <p className="rounded-[5px] border border-dashed border-[#D8D0C6] p-5 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">No translation providers configured yet.</p>}
    {providers.map(provider => {
      const { error } = resolveProviderCredential(provider.kind, provider.credentialEnv, process.env);
      const used = today.get(provider.id);
      return <Card key={provider.id} className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">{provider.name}</h2>
          <p className="mt-1 text-sm text-[#655F6D] dark:text-[#AAA5B7]">{provider.kind} · {provider.enabled ? "Enabled" : "Paused"} · {error ?? (provider.credentialEnv ? "Credential configured" : "No credential")}</p>
          <p className="mt-1 text-xs leading-5 text-[#746D7D] dark:text-[#A8A3B5]">Today · {used?.requests ?? 0} requests · {(used?.characters ?? 0).toLocaleString()} input characters
            {used?.failed ? " · " + used.failed + " failed" : ""}
            {used?.reserved ? " · " + used.reserved + " pending" : ""}</p>
        </div>
        <ProviderForm initial={{ id: provider.id, name: provider.name, kind: provider.kind,
          endpoint: provider.endpoint, model: provider.model, credentialEnv: provider.credentialEnv,
          dailyRequestsPerTranslator: provider.dailyRequestsPerTranslator,
          dailyCharacters: provider.dailyCharacters, enabled: provider.enabled }} />
      </Card>;
    })}
    <Card className="p-5">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Add provider</h2>
      <div className="mt-4">
        <ProviderForm key={providers.length} add initial={{ id: 0, name: "", kind: "GEMINI", endpoint: null,
          model: "gemini-3.8-flash", credentialEnv: "GEMINI_API_KEY",
          dailyRequestsPerTranslator: 40, dailyCharacters: 1000000, enabled: false }} />
      </div>
    </Card>
  </div>;
}
