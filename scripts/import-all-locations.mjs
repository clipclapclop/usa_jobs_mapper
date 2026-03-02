import fs from "node:fs/promises";
import path from "node:path";
import { envOrThrow, loadEnvFiles } from "./lib/env.mjs";

const BATCH_SIZE = 1000;

function normalizeLocationName(raw) {
  return raw
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function postBatch(url, serviceRole, rows) {
  const response = await fetch(`${url}/rest/v1/resolved_locations?on_conflict=normalized_name`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify(rows),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Import batch failed (${response.status}): ${detail}`);
  }
}

async function loadRows(file) {
  const content = await fs.readFile(file, "utf8");
  const lines = content.split(/\r?\n/).filter(Boolean);
  const rows = [];
  for (const line of lines) {
    const [name, lat, lng] = line.split("\t");
    if (!name || !lat || !lng) continue;
    const latitude = Number.parseFloat(lat);
    const longitude = Number.parseFloat(lng);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) continue;
    rows.push({
      normalized_name: normalizeLocationName(name),
      display_name: name.trim(),
      latitude,
      longitude,
    });
  }
  return rows;
}

async function main() {
  await loadEnvFiles();
  const url = envOrThrow("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRole = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");

  const files = [
    path.join(process.cwd(), "data", "locations.txt"),
    path.join(process.cwd(), "data", "added_locations.txt"),
  ];

  const merged = new Map();
  for (const file of files) {
    const rows = await loadRows(file);
    for (const row of rows) {
      // Later files override earlier files for same normalized key.
      merged.set(row.normalized_name, row);
    }
  }

  const allRows = Array.from(merged.values());
  if (allRows.length === 0) {
    console.log("No rows found.");
    return;
  }

  let imported = 0;
  for (let i = 0; i < allRows.length; i += BATCH_SIZE) {
    const batch = allRows.slice(i, i + BATCH_SIZE);
    await postBatch(url, serviceRole, batch);
    imported += batch.length;
    console.log(`Imported ${imported}/${allRows.length}`);
  }

  console.log(`Import complete. Upserted ${allRows.length} locations into resolved_locations.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
