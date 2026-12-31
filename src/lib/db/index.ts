import postgres from 'postgres';
import * as schema from "./schema";
import * as relation from "./relations";
import { drizzle } from 'drizzle-orm/postgres-js';
import { SUPABASE_CA_CERT } from "./supabase-ca";

const connectionString = process.env.POSTGRES_URL || process.env.DIRECT_URL;

if (!connectionString) {
  throw new Error('Missing database connection string. Set POSTGRES_URL or DIRECT_URL in your environment.');
}

function buildConnectionOptions(rawUrl: string) {
  const url = new URL(rawUrl);
  const isSupabase =
    url.hostname.endsWith(".supabase.co") ||
    url.hostname.endsWith(".pooler.supabase.com");

  if (!isSupabase) {
    return { url: rawUrl, options: { prepare: false } };
  }

  // Verify Supabase's certificate chain explicitly instead of trusting any
  // certificate (or requiring NODE_TLS_REJECT_UNAUTHORIZED=0).
  url.searchParams.delete("sslmode");
  url.searchParams.delete("sslrootcert");

  return {
    url: url.toString(),
    options: {
      prepare: false,
      ssl: {
        ca: process.env.SUPABASE_CA_CERT || SUPABASE_CA_CERT,
        rejectUnauthorized: true,
      },
    },
  };
}

const { url, options } = buildConnectionOptions(connectionString);
export const dbClient = postgres(url, options);

export const db = drizzle(dbClient, { schema: { ...schema, ...relation } });
