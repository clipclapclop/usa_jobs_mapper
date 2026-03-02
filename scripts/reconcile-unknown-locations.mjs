const PAGE_SIZE = 1000;
import fs from "node:fs/promises";
import path from "node:path";

async function loadEnvFiles() {
  const files = [
    path.join(process.cwd(), ".env"),
    path.join(process.cwd(), ".env.local"),
  ];

  for (const file of files) {
    try {
      const content = await fs.readFile(file, "utf8");
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const idx = trimmed.indexOf("=");
        if (idx <= 0) continue;
        const key = trimmed.slice(0, idx).trim();
        let value = trimmed.slice(idx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }
    } catch {
      // Ignore missing env files.
    }
  }
}

function envOrThrow(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing env var: ${name}`);
  }
  return value;
}

async function fetchUnknownPage(url, serviceRole, offset) {
  const response = await fetch(
    `${url}/rest/v1/unknown_locations?select=normalized_name&order=normalized_name.asc&limit=${PAGE_SIZE}&offset=${offset}`,
    {
      method: "GET",
      headers: {
        apikey: serviceRole,
        Authorization: `Bearer ${serviceRole}`,
      },
      cache: "no-store",
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Failed fetching unknown locations (${response.status}): ${detail}`);
  }
  return response.json();
}

async function fetchResolvedSet(url, serviceRole) {
  let offset = 0;
  const set = new Set();
  while (true) {
    const response = await fetch(
      `${url}/rest/v1/resolved_locations?select=normalized_name&order=normalized_name.asc&limit=${PAGE_SIZE}&offset=${offset}`,
      {
        method: "GET",
        headers: {
          apikey: serviceRole,
          Authorization: `Bearer ${serviceRole}`,
        },
        cache: "no-store",
      },
    );
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Failed fetching resolved locations (${response.status}): ${detail}`);
    }
    const rows = await response.json();
    if (!rows.length) break;
    for (const row of rows) {
      if (row.normalized_name) {
        set.add(row.normalized_name);
      }
    }
    offset += rows.length;
  }
  return set;
}

async function deleteUnknownBatch(url, serviceRole, normalizedNames) {
  if (normalizedNames.length === 0) return;
  const inClause = normalizedNames.map((name) => `"${name.replace(/"/g, '\\"')}"`).join(",");
  const response = await fetch(
    `${url}/rest/v1/unknown_locations?normalized_name=in.(${encodeURIComponent(inClause)})`,
    {
      method: "DELETE",
      headers: {
        apikey: serviceRole,
        Authorization: `Bearer ${serviceRole}`,
      },
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Failed deleting unknown locations (${response.status}): ${detail}`);
  }
}

async function main() {
  await loadEnvFiles();
  const url = envOrThrow("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRole = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");

  const resolvedSet = await fetchResolvedSet(url, serviceRole);
  console.log(`Loaded ${resolvedSet.size} resolved normalized names.`);

  let offset = 0;
  let deleted = 0;

  while (true) {
    const unknownRows = await fetchUnknownPage(url, serviceRole, offset);
    if (!unknownRows.length) break;

    const toDelete = unknownRows
      .map((row) => row.normalized_name)
      .filter((name) => typeof name === "string" && resolvedSet.has(name));

    for (let i = 0; i < toDelete.length; i += PAGE_SIZE) {
      const batch = toDelete.slice(i, i + PAGE_SIZE);
      await deleteUnknownBatch(url, serviceRole, batch);
      deleted += batch.length;
    }

    offset += unknownRows.length;
    console.log(`Scanned ${offset} unknown rows, deleted ${deleted}`);
  }

  console.log(`Reconcile complete. Deleted ${deleted} unknown rows already present in resolved_locations.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
