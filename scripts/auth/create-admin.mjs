#!/usr/bin/env node

/**
 * Create (or promote) a development admin account.
 *
 * Requires in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY  (script-only; do not expose to the client)
 *   DIRECT_URL
 *   DEVELOPMENT_SUPABASE_PROJECT_REF
 *
 * Usage:
 *   npm run auth:admin -- --email admin@example.com --password 'strong-password'
 */

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const name = key.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[name] = true;
    } else {
      args[name] = next;
      i += 1;
    }
  }
  return args;
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function assertSafeTargets(client, supabaseUrl, developmentRef) {
  const direct = client.host === `db.${developmentRef}.supabase.co`;
  const pooled = client.host.endsWith(".pooler.supabase.com") &&
    client.user.endsWith(`.${developmentRef}`);
  if (!direct && !pooled) {
    throw new Error(
      "Refusing to write: DIRECT_URL does not target DEVELOPMENT_SUPABASE_PROJECT_REF"
    );
  }
  const auth = new URL(supabaseUrl);
  if (auth.origin !== `https://${developmentRef}.supabase.co` ||
      auth.username || auth.password || auth.pathname !== "/" || auth.search || auth.hash) {
    throw new Error(
      "Refusing to write: NEXT_PUBLIC_SUPABASE_URL does not target DEVELOPMENT_SUPABASE_PROJECT_REF"
    );
  }
}

function getSslConfig() {
  const certFromEnv = process.env.SUPABASE_CA_CERT;
  if (certFromEnv) return { ca: certFromEnv, rejectUnauthorized: true };
  const certPath = path.join(process.cwd(), "certs", "prod-ca-2021.crt");
  return { ca: readFileSync(certPath, "utf8"), rejectUnauthorized: true };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const email = args.email || process.env.ADMIN_EMAIL;
  if (!email) {
    throw new Error(
      "Provide --email <address> (or set ADMIN_EMAIL) for the admin account"
    );
  }

  let password = args.password || process.env.ADMIN_PASSWORD;
  let generatedPassword = false;
  if (!password) {
    password = randomBytes(24).toString("base64url");
    generatedPassword = true;
  }

  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const targetUrl = requireEnv("DIRECT_URL");
  const developmentRef = requireEnv("DEVELOPMENT_SUPABASE_PROJECT_REF");
  const client = new pg.Client({
    connectionString: targetUrl,
    ssl: getSslConfig(),
  });
  assertSafeTargets(client, supabaseUrl, developmentRef);

  const authHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  let userId;
  const createResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: {},
    }),
  });

  const createBody = await createResponse.json().catch(() => ({}));
  if (!createResponse.ok) {
    const alreadyExists =
      createResponse.status === 422 ||
      /already.*(registered|exists)/i.test(
        `${createBody.msg ?? ""} ${createBody.error_description ?? ""}`
      );
    if (!alreadyExists) {
      throw new Error(
        createBody.msg ||
          createBody.error_description ||
          `Supabase Auth returned ${createResponse.status}`
      );
    }

    let page = 1;
    while (!userId) {
      const listResponse = await fetch(
        `${supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=1000`,
        { headers: authHeaders }
      );
      const listBody = await listResponse.json().catch(() => ({}));
      if (!listResponse.ok) {
        throw new Error(
          listBody.msg ||
            listBody.error_description ||
            `Supabase Auth returned ${listResponse.status}`
        );
      }
      const users = listBody.users ?? [];
      const match = users.find(
        (user) => user.email?.toLowerCase() === email.toLowerCase()
      );
      if (match) {
        userId = match.id;
        break;
      }
      if (users.length < 1000) break;
      page += 1;
    }
    if (!userId) {
      throw new Error(
        `A user with email ${email} already exists but could not be found`
      );
    }
    console.log("User already exists in Supabase Auth; promoting existing account.");
  } else {
    userId = createBody.id;
  }

  await client.connect();
  try {
    const result = await client.query(
      `INSERT INTO "Profile" ("id", "email", "role")
       VALUES ($1, $2, 'ADMIN')
       ON CONFLICT ("id") DO UPDATE
         SET "role" = 'ADMIN', "email" = EXCLUDED."email"
       RETURNING "id", "email", "role"`,
      [userId, email]
    );

    const redisUrl =
      process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const redisToken =
      process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (redisUrl && redisToken) {
      try {
        const { Redis } = await import("@upstash/redis");
        const redis = new Redis({ url: redisUrl, token: redisToken });
        await redis.del(`v4:${supabaseUrl}:${process.env.VERCEL_ENV ?? "local"}:role:${userId}`);
      } catch (error) {
        console.warn(
          `Could not invalidate cached role for ${userId}: ${error.message}`
        );
      }
    }

    console.log(
      JSON.stringify(
        {
          id: result.rows[0].id,
          email: result.rows[0].email,
          role: result.rows[0].role,
          ...(generatedPassword ? { password } : {}),
        },
        null,
        2
      )
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`Could not create admin: ${error.message}`);
  process.exit(1);
});
