import { requireAdminProfile } from "@/lib/auth/server";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { translationProvider } from "@/lib/db/schema";
import { translationUsageToday } from "@/lib/db/translation";
import { ProviderForm } from "./provider-form";
import { asc } from "drizzle-orm";

export default async function ProvidersPage() {
  await requireAdminProfile();
  const [providers, usage] = await Promise.all([
    db.select().from(translationProvider).orderBy(asc(translationProvider.name)),
    translationUsageToday(),
  ]);
  const today = new Map(usage.map(row => [row.id, row]));
  return <div className="space-y-6">
    <h1 className="text-3xl font-bold">Translation providers</h1>
    <p>Provider keys stay in server environment variables. Add the setting name here, then configure its value in the deployment.</p>
    {providers.map(provider => {
      const envName = provider.credentialEnv;
      const configured = !envName || ((envName === "GEMINI_API_KEY" || /^TRANSLATION_PROVIDER_[A-Z0-9_]{1,80}$/.test(envName)) &&
        Boolean(process.env[envName]));
      const used = today.get(provider.id);
      return <Card key={provider.id} className="space-y-4 p-5" accent="purple">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-semibold">{provider.name}</h2>
            <p>{provider.kind} · {provider.enabled ? "Enabled" : "Paused"} · {configured ? "Credential configured" : "Credential missing"}</p>
            <p>Today · {used?.requests ?? 0} requests · {(used?.characters ?? 0).toLocaleString()} input characters
              {used?.failed ? " · " + used.failed + " failed" : ""}
              {used?.reserved ? " · " + used.reserved + " pending" : ""}</p></div>
        </div>
        <ProviderForm initial={{ id: provider.id, name: provider.name, kind: provider.kind,
          endpoint: provider.endpoint, model: provider.model, credentialEnv: provider.credentialEnv,
          dailyRequestsPerTranslator: provider.dailyRequestsPerTranslator,
          dailyCharacters: provider.dailyCharacters, enabled: provider.enabled }} />
      </Card>;
    })}
    <Card className="space-y-4 p-5" accent="cyan">
      <h2 className="text-xl font-bold">Add provider</h2>
      <ProviderForm add initial={{ id: 0, name: "", kind: "GEMINI", endpoint: null,
        model: "gemini-3.8-flash", credentialEnv: "GEMINI_API_KEY",
        dailyRequestsPerTranslator: 40, dailyCharacters: 1000000, enabled: false }} />
    </Card>
  </div>;
}
