import { logger } from "@/lib/logger";

type ResolvedLocation = {
  normalized_name: string;
  display_name: string;
  latitude: number;
  longitude: number;
};

export type UnknownLocationRow = {
  normalized_name: string;
  display_name: string;
  first_seen_at: string;
  last_seen_at: string;
  seen_count: number;
};

function envOrThrow(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getAdminConfig() {
  return {
    url: envOrThrow("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: envOrThrow("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

async function supabaseRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { url, serviceRoleKey } = getAdminConfig();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Supabase request failed (${response.status}): ${detail}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

async function supabaseRpc<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const { url, serviceRoleKey } = getAdminConfig();
  const response = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Supabase RPC failed (${response.status}): ${detail}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export function normalizeLocationName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchResolvedLocationsByNames(names: string[]): Promise<Map<string, ResolvedLocation>> {
  const normalizedNames = Array.from(new Set(names.map(normalizeLocationName).filter(Boolean)));
  if (normalizedNames.length === 0) {
    return new Map();
  }

  const inList = normalizedNames
    .map((name) => `"${name.replace(/"/g, '\\"')}"`)
    .join(",");
  const path =
    `resolved_locations?select=normalized_name,display_name,latitude,longitude` +
    `&normalized_name=in.(${encodeURIComponent(inList)})`;

  const rows = await supabaseRequest<ResolvedLocation[]>(path, { method: "GET" });
  const map = new Map<string, ResolvedLocation>();
  for (const row of rows) {
    map.set(row.normalized_name, row);
  }
  return map;
}

export async function upsertUnknownLocations(rawNames: string[]): Promise<void> {
  const deduped = Array.from(new Set(rawNames.map((name) => name.trim()).filter(Boolean)));
  if (deduped.length === 0) {
    return;
  }

  const payload = deduped.map((rawName) => ({
    normalized_name: normalizeLocationName(rawName),
    display_name: rawName,
  }));

  try {
    await supabaseRpc<void>("upsert_unknown_locations", { entries: payload });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    logger.warn("supabase.upsert_unknown_locations.failed", {
      error: message,
      attempted_count: payload.length,
    });
  }
}

export async function listUnknownLocations(limit = 500): Promise<UnknownLocationRow[]> {
  const path =
    `unknown_locations?select=normalized_name,display_name,first_seen_at,last_seen_at,seen_count` +
    `&order=seen_count.desc&order=last_seen_at.desc&limit=${limit}`;
  return supabaseRequest<UnknownLocationRow[]>(path, { method: "GET" });
}

export async function resolveUnknownLocation(
  normalizedName: string,
  displayName: string,
  latitude: number,
  longitude: number,
): Promise<void> {
  const row = [
    {
      normalized_name: normalizedName,
      display_name: displayName,
      latitude,
      longitude,
    },
  ];
  await supabaseRequest(
    "resolved_locations?on_conflict=normalized_name",
    {
      method: "POST",
      headers: {
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify(row),
    },
  );
  await deleteUnknownLocation(normalizedName);
}

export async function deleteUnknownLocation(normalizedName: string): Promise<void> {
  await supabaseRequest(
    `unknown_locations?normalized_name=eq.${encodeURIComponent(normalizedName)}`,
    {
      method: "DELETE",
    },
  );
}
