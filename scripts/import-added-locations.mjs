import fs from "node:fs/promises";
import path from "node:path";
import { envOrThrow, loadEnvFiles } from "./lib/env.mjs";

function normalizeLocationName(raw) {
  return raw
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  await loadEnvFiles();
  const url = envOrThrow("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRole = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");

  const file = path.join(process.cwd(), "data", "added_locations.txt");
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

  if (rows.length === 0) {
    console.log("No rows found.");
    return;
  }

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
    throw new Error(`Import failed (${response.status}): ${detail}`);
  }

  console.log(`Imported ${rows.length} rows from data/added_locations.txt.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
