#!/usr/bin/env node

/**
 * Copy production reading content into an empty development database.
 *
 * Source: read-only Supabase CLI queries against SOURCE_SUPABASE_PROJECT_REF.
 * Target: PostgreSQL connection from DIRECT_URL (must belong to
 *         DEVELOPMENT_SUPABASE_PROJECT_REF).
 *
 * Only RichText, Novel, Volume and Chapter are copied. User, Comment and auth
 * data are intentionally excluded.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });

const EXPORT_DIR = path.join(process.cwd(), "scripts", "output", "supabase-copy");
const BATCH_SIZE = 50;
const PAGE_SIZE = 50;

const TABLES = [
  {
    name: "RichText",
    file: "rich-text.json",
    columns: ["id", "text", "html", "markdown"],
  },
  {
    name: "Novel",
    file: "novel.json",
    columns: [
      "id",
      "slug",
      "title",
      "thumbnail",
      "createdAt",
      "publishedAt",
      "updatedAt",
      "richTextId",
    ],
  },
  {
    name: "Volume",
    file: "volume.json",
    columns: [
      "id",
      "createdAt",
      "publishedAt",
      "updatedAt",
      "number",
      "title",
      "novelId",
    ],
  },
  {
    name: "Chapter",
    file: "chapter.json",
    columns: [
      "id",
      "premium",
      "slug",
      "novelId",
      "volumeId",
      "serial",
      "number",
      "title",
      "createdAt",
      "publishedAt",
      "updatedAt",
      "richTextId",
    ],
  },
];

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseCliJson(output) {
  const start = output.indexOf("{");
  if (start === -1) {
    throw new Error("Supabase CLI did not return JSON output");
  }
  return JSON.parse(output.slice(start));
}

function querySource(projectRef, sql) {
  const output = execFileSync(
    "supabase",
    [
      "db",
      "query",
      "--remote",
      projectRef,
      "--read-only",
      "--output-format",
      "json",
      sql,
    ],
    {
      encoding: "utf8",
      maxBuffer: 128 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  const result = parseCliJson(output);
  if (result._tag === "Error") {
    throw new Error(
      `Source query failed: ${result.error?.message ?? "unknown error"}`
    );
  }
  return result.rows ?? [];
}

function assertSafeTargets(sourceRef, developmentRef, targetUrl) {
  if (sourceRef === developmentRef) {
    throw new Error(
      "SOURCE_SUPABASE_PROJECT_REF and DEVELOPMENT_SUPABASE_PROJECT_REF must be different"
    );
  }

  const parsed = new URL(targetUrl);
  const username = decodeURIComponent(parsed.username);
  const belongsToDevelopmentProject =
    username.endsWith(`.${developmentRef}`) ||
    parsed.hostname.includes(`${developmentRef}.supabase.co`);

  if (!belongsToDevelopmentProject) {
    throw new Error(
      "Refusing to write: DIRECT_URL does not target DEVELOPMENT_SUPABASE_PROJECT_REF"
    );
  }

  if (targetUrl.includes(sourceRef)) {
    throw new Error("Refusing to write: DIRECT_URL references the source project");
  }
}

function getSslConfig() {
  const certFromEnv = process.env.SUPABASE_CA_CERT;
  if (certFromEnv) {
    return { ca: certFromEnv, rejectUnauthorized: true };
  }

  const certPath = path.join(process.cwd(), "certs", "prod-ca-2021.crt");
  return { ca: readFileSync(certPath, "utf8"), rejectUnauthorized: true };
}

async function exportTable(sourceRef, table) {
  const rows = [];
  let lastId = 0;

  while (true) {
    const sql = `select row_to_json(t) as row from (select * from "${table.name}" where id > ${lastId} order by id limit ${PAGE_SIZE}) t`;
    const page = querySource(sourceRef, sql).map((entry) => entry.row);
    rows.push(...page);

    if (page.length < PAGE_SIZE) break;
    const nextLastId = page[page.length - 1].id;
    if (!Number.isInteger(nextLastId) || nextLastId <= lastId) {
      throw new Error(`Unexpected pagination result for ${table.name}`);
    }
    lastId = nextLastId;
  }

  const filePath = path.join(EXPORT_DIR, table.file);
  await writeFile(filePath, JSON.stringify(rows, null, 2), { mode: 0o600 });
  console.log(`Exported ${rows.length} rows from source table ${table.name}`);
  return rows;
}

function getSourceStats(sourceRef, table) {
  const sql = `select count(*)::bigint as count, md5(coalesce(string_agg(md5(row_to_json(t)::text), '' order by t.id), '')) as hash from "${table.name}" t`;
  return querySource(sourceRef, sql)[0];
}

async function main() {
  const sourceRef = requireEnv("SOURCE_SUPABASE_PROJECT_REF");
  const developmentRef = requireEnv("DEVELOPMENT_SUPABASE_PROJECT_REF");
  const targetUrl = requireEnv("DIRECT_URL");

  assertSafeTargets(sourceRef, developmentRef, targetUrl);

  await mkdir(EXPORT_DIR, { recursive: true, mode: 0o700 });

  const client = new pg.Client({
    connectionString: targetUrl,
    ssl: getSslConfig(),
  });
  await client.connect();

  try {
    for (const table of TABLES) {
      const result = await client.query(
        `select count(*)::int as count from "${table.name}"`
      );
      if (result.rows[0].count !== 0) {
        throw new Error(
          `Refusing to copy: target table ${table.name} is not empty (${result.rows[0].count} rows)`
        );
      }
    }

    console.log("Exporting production content (read-only)...");
    const exported = new Map();
    const sourceStats = new Map();
    for (const table of TABLES) {
      exported.set(table.name, await exportTable(sourceRef, table));
      sourceStats.set(table.name, getSourceStats(sourceRef, table));
    }

    console.log("Importing content into development database...");
    await client.query("BEGIN");
    try {
      for (const table of TABLES) {
        const rows = exported.get(table.name);
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const batch = rows.slice(i, i + BATCH_SIZE);
          const values = [];
          const placeholders = batch.map((row, rowIndex) => {
            const tuple = table.columns.map((column, columnIndex) => {
              if (!(column in row)) {
                throw new Error(
                  `Source row for ${table.name} is missing column ${column}`
                );
              }
              values.push(row[column]);
              return `$${rowIndex * table.columns.length + columnIndex + 1}`;
            });
            return `(${tuple.join(", ")})`;
          });

          await client.query(
            `INSERT INTO "${table.name}" (${table.columns
              .map((column) => `"${column}"`)
              .join(", ")}) VALUES ${placeholders.join(", ")}`,
            values
          );
        }

        await client.query(
          `SELECT setval(pg_get_serial_sequence('"${table.name}"', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${table.name}"`
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }

    console.log("Verifying copied content...");
    const foreignKeyChecks = [
      [
        "Novel.richTextId -> RichText.id",
        'select count(*)::int as count from "Novel" n left join "RichText" r on r.id = n."richTextId" where r.id is null',
      ],
      [
        "Volume.novelId -> Novel.id",
        'select count(*)::int as count from "Volume" v left join "Novel" n on n.id = v."novelId" where n.id is null',
      ],
      [
        "Chapter.novelId -> Novel.id",
        'select count(*)::int as count from "Chapter" c left join "Novel" n on n.id = c."novelId" where n.id is null',
      ],
      [
        "Chapter.volumeId -> Volume.id",
        'select count(*)::int as count from "Chapter" c left join "Volume" v on v.id = c."volumeId" where v.id is null',
      ],
      [
        "Chapter.richTextId -> RichText.id",
        'select count(*)::int as count from "Chapter" c left join "RichText" r on r.id = c."richTextId" where r.id is null',
      ],
    ];

    for (const [label, sql] of foreignKeyChecks) {
      const result = await client.query(sql);
      if (result.rows[0].count !== 0) {
        throw new Error(`Foreign-key verification failed: ${label}`);
      }
    }

    for (const table of TABLES) {
      const targetStats = (
        await client.query(
          `select count(*)::bigint as count, md5(coalesce(string_agg(md5(row_to_json(t)::text), '' order by t.id), '')) as hash from "${table.name}" t`
        )
      ).rows[0];
      const source = sourceStats.get(table.name);

      if (
        String(targetStats.count) !== String(source.count) ||
        targetStats.hash !== source.hash
      ) {
        throw new Error(
          `Verification failed for ${table.name}: source=${source.count}/${source.hash} target=${targetStats.count}/${targetStats.hash}`
        );
      }
      console.log(
        `${table.name}: ${source.count} rows verified (${source.hash})`
      );
    }

    console.log("Production content copy complete.");
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`Copy failed: ${error.message}`);
  process.exit(1);
});
