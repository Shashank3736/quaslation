import { readFile } from "node:fs/promises";
import pg from "pg";
import { localClient } from "../migrate/v4/rehearsal.mjs";
import { checkHistory } from "../migrate/v4/full.mjs";

const env = process.env;
const [mode, ref, origin] = process.argv.slice(2);
const local = mode === "local";
const production = mode === "production";
const issues = [];
function check(ok, message) {
  if (!ok) issues.push(message);
}

async function connection() {
  check(["local", "preview", "production"].includes(mode), "Choose local, preview or production.");
  check(process.version.slice(1) === (await readFile(".node-version", "utf8")).trim(), "Use the pinned Node version.");
  check(env.RELEASE_CRON_SECRET?.trim().length >= 32, "Set a scheduler secret of at least 32 characters.");
  check(env.V4_PAUSE_RELEASES !== "1", "Publishing is paused.");
  check(/^[A-Za-z0-9_-]{1,80}$/.test(env.V4_CACHE_EPOCH ?? ""), "Set a unique V4_CACHE_EPOCH for this snapshot.");
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
  let publicKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
  if (key.split(".").length === 3) {
    // This is a configuration check only. Verify login against Auth separately.
    try {
      const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url"));
      publicKey = claims.role === "anon" && (local || claims.ref === ref);
    } catch { publicKey = false; }
  }
  check(publicKey, "Check the Supabase publishable key.");
  const redis = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  check(Boolean(redis) === Boolean(token), "Incomplete Redis credentials.");
  if (!production) {
    check(env.V4_REHEARSAL_MODE === "1", "Enable V4_REHEARSAL_MODE for rehearsal.");
    check(!env.DISCORD_WEBHOOK_URL && !env.DISCORD_WEBHOOK_SUPPORT_URL, "Remove rehearsal webhooks.");
  } else {
    check(env.V4_REHEARSAL_MODE !== "1", "Disable rehearsal mode before production.");
    check(URL.parse(env.DISCORD_WEBHOOK_URL)?.protocol === "https:", "Configure the production release webhook.");
  }
  if (local) {
    check(env.DIRECT_URL === env.V4_REHEARSAL_URL && (!env.POSTGRES_URL || env.POSTGRES_URL === env.DIRECT_URL),
      "Use the isolated local URL for migration and runtime.");
    for (const value of [env.NEXT_PUBLIC_SITE_URL, env.NEXT_PUBLIC_SUPABASE_URL])
      check(["localhost", "127.0.0.1"].includes(URL.parse(value)?.hostname), "Expected a loopback site and Auth endpoint.");
    check(!redis, "Use direct role reads for the isolated local preflight.");
    return issues.length ? null : localClient(env.V4_REHEARSAL_URL);
  }
  check(/^[a-z0-9]{20}$/.test(ref ?? "") && ref !== env.SOURCE_SUPABASE_PROJECT_REF,
    "Supply an independent destination project reference distinct from the source.");
  check(!env.VERCEL_ENV || env.VERCEL_ENV === mode, "Deployment environment mismatch.");
  check(env.NEXT_PUBLIC_SUPABASE_URL === `https://${ref}.supabase.co`, "Auth project mismatch.");
  const site = URL.parse(origin);
  check(site?.protocol === "https:" && site.origin === origin && env.NEXT_PUBLIC_SITE_URL === origin,
    "Check the exact HTTPS site and callback origin.");
  if (!production) check(!["quaslation.com", "www.quaslation.com"].includes(site?.hostname), "Use a separate preview origin.");
  for (const value of [env.DIRECT_URL, env.POSTGRES_URL || env.DIRECT_URL]) {
    const db = URL.parse(value);
    check(db && ["postgres:", "postgresql:"].includes(db.protocol) && db.pathname === "/postgres" &&
      (db.hostname === `db.${ref}.supabase.co` ||
        (db.hostname.endsWith(".pooler.supabase.com") && db.username.endsWith("." + ref))) &&
      [...db.searchParams.keys()].every(key => ["sslmode", "pgbouncer"].includes(key)),
      "Database project or connection options mismatch.");
  }
  if (issues.length) return null;
  const db = new URL(env.DIRECT_URL);
  return new pg.Client({
    host: db.hostname, port: Number(db.port || 5432), user: decodeURIComponent(db.username),
    password: decodeURIComponent(db.password), database: "postgres", connectionTimeoutMillis: 5000,
    ssl: { rejectUnauthorized: true, ca: env.SUPABASE_CA_CERT || await readFile("certs/prod-ca-2021.crt", "utf8") },
  });
}

let client;
try {
  client = await connection();
  if (client) {
    await client.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SET LOCAL statement_timeout = '15s'; SET LOCAL row_security = off");
    await checkHistory(client);
    const { rows: [state] } = await client.query(`
      SELECT
        (SELECT count(*)::int FROM public."Novel") AS novels,
        (SELECT count(*)::int FROM public."ArchivedComment") AS archived,
        (SELECT count(*)::int FROM public."Profile" WHERE role='ADMIN') AS admins,
        EXISTS (SELECT FROM public."Profile" p JOIN auth.users u ON u.id::text=p.id
          WHERE p.role='ADMIN' AND p.id=$1 AND u.email_confirmed_at IS NOT NULL
            AND lower(u.email)=lower(p.email)) AS verified,
        (SELECT count(*)::int FROM pg_trigger WHERE tgrelid='auth.users'::regclass
          AND tgenabled IN ('O','A') AND tgname IN ('on_auth_user_created','on_auth_user_updated','on_auth_user_deleted')) AS triggers,
        (SELECT count(*)::int FROM public."NotificationDelivery" WHERE status IN ('PENDING','SENDING','UNCERTAIN')) AS outstanding,
        (SELECT count(*)::int FROM public."TranslationUsage" WHERE state='RESERVED' AND "createdAt"<now()-interval '5 minutes') AS stalled,
        (SELECT count(*)::int FROM public."ChapterRelease" WHERE
          ("unlockedAt" IS NULL AND "publicAt"<=now()-interval '4 minutes') OR
          ("releasedAt" IS NULL AND "scheduledAt"<=now()-interval '4 minutes')) AS overdue
      `, [env.V4_ADMIN_ID || null]);
    console.table(state);
    check(state.novels > 0, "No imported titles.");
    check(state.triggers === 3, "Auth triggers missing or disabled.");
    if (!local) check(state.admins === 1 && state.verified, "Verify the single confirmed first administrator against V4_ADMIN_ID.");
    check(!state.outstanding && !state.stalled && !state.overdue, "Investigate delivery, unlock or provider backlog.");
    const { rows } = await client.query('SELECT kind, "credentialEnv", "dailyRequestsPerTranslator", "dailyCharacters" FROM public."TranslationProvider" WHERE enabled');
    for (const provider of rows) {
      const key = provider.credentialEnv;
      check(provider.dailyRequestsPerTranslator >= 1 && provider.dailyRequestsPerTranslator <= 10000 &&
        provider.dailyCharacters >= 1 && provider.dailyCharacters <= 100000000, "Invalid provider limits.");
      if (key && provider.kind === "GRADIO")
        check(env[key]?.startsWith("hf_"), "Check the Gradio provider credential.");
      if (provider.kind === "GEMINI" || key)
        check(key && /^(GEMINI_API_KEY|TRANSLATION_PROVIDER_[A-Z0-9_]{1,80})$/.test(key) && env[key],
          "Check credentials for an enabled " + provider.kind + " provider.");
    }
    await client.query("ROLLBACK");
  }
} catch (error) {
  issues.push("Preflight could not verify the target. Check the connection, permissions and migration history." +
    (error.code ? " Code " + error.code : ""));
} finally {
  if (client) await client.end();
}
if (issues.length) {
  for (const message of new Set(issues)) console.error(message);
  process.exitCode = 1;
} else console.log("Preflight passed for " + mode + ". Record independent cutover evidence in the runbook.");
