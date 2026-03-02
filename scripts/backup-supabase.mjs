import fs from "node:fs/promises";
import path from "node:path";
import { envOrThrow, loadEnvFiles } from "./lib/env.mjs";

const PAGE_SIZE = 5000;

function timestampSlug() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

function csvEscape(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

async function fetchTableRows(url, serviceRole, table, selectColumns, orderColumn) {
  let offset = 0;
  const rows = [];

  while (true) {
    const requestUrl =
      `${url}/rest/v1/${table}?select=${encodeURIComponent(selectColumns.join(","))}` +
      `&order=${encodeURIComponent(orderColumn)}.asc&limit=${PAGE_SIZE}&offset=${offset}`;
    const response = await fetch(requestUrl, {
      method: "GET",
      headers: {
        apikey: serviceRole,
        Authorization: `Bearer ${serviceRole}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Failed fetching ${table} (${response.status}): ${detail}`);
    }

    const page = await response.json();
    if (!Array.isArray(page) || page.length === 0) {
      break;
    }
    rows.push(...page);
    offset += page.length;
  }

  return rows;
}

function toCsv(columns, rows) {
  const header = columns.join(",");
  const body = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(",")).join("\n");
  return `${header}\n${body}\n`;
}

async function main() {
  await loadEnvFiles();
  const url = envOrThrow("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRole = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");

  const backupRoot = path.join(process.cwd(), "backups");
  await fs.mkdir(backupRoot, { recursive: true });

  const slug = timestampSlug();
  const targetDir = path.join(backupRoot, `supabase-${slug}`);
  await fs.mkdir(targetDir, { recursive: true });

  const tableConfigs = [
    {
      table: "resolved_locations",
      orderColumn: "normalized_name",
      columns: [
        "normalized_name",
        "display_name",
        "latitude",
        "longitude",
        "created_at",
        "updated_at",
      ],
    },
    {
      table: "unknown_locations",
      orderColumn: "normalized_name",
      columns: [
        "normalized_name",
        "display_name",
        "seen_count",
        "first_seen_at",
        "last_seen_at",
      ],
    },
  ];

  const manifest = {
    generated_at: new Date().toISOString(),
    backup_dir: targetDir,
    tables: {},
  };

  for (const config of tableConfigs) {
    const rows = await fetchTableRows(url, serviceRole, config.table, config.columns, config.orderColumn);
    const csv = toCsv(config.columns, rows);
    const outputFile = path.join(targetDir, `${config.table}.csv`);
    await fs.writeFile(outputFile, csv, "utf8");
    manifest.tables[config.table] = {
      row_count: rows.length,
      file: path.relative(process.cwd(), outputFile),
    };
    console.log(`Backed up ${config.table}: ${rows.length} rows`);
  }

  const manifestFile = path.join(targetDir, "manifest.json");
  await fs.writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`Backup complete: ${path.relative(process.cwd(), targetDir)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

