import { readFile } from "node:fs/promises";
import path from "node:path";
import { logger } from "@/lib/logger";
import {
  fetchResolvedLocationsByNames,
  normalizeLocationName,
  upsertUnknownLocations,
} from "@/lib/supabaseAdmin";

export type SortField =
  | "default"
  | "opendate"
  | "closedate"
  | "jobtitle"
  | "salary"
  | "location"
  | "department"
  | "title";

export type SortDirection = "Asc" | "Desc";

export type SearchQuery = {
  keyword: string;
  position_title: string;
  hiring_path: string[];
  pay_grade_low: string;
  pay_grade_high: string;
  organization: string[];
  job_category_code: string;
  relocation_indicator: boolean;
  position_schedule_type_code: string[];
  location_name: string;
  radius: string;
  continental_us: boolean;
  zoom_on_radius: boolean;
  sort_field: SortField;
  sort_direction: SortDirection;
  page: string;
};

export type Location = {
  name: string;
  latitude: string;
  longitude: string;
  found: boolean;
};

export type Position = {
  title: string;
  url: string;
  id: string;
  locations: Location[];
  orginization: string;
  department: string;
  low_grade: string;
  high_grade: string;
};

export type SearchResult = {
  total_search_results: number;
  current_page: number;
  number_of_pages: number;
  positions: Position[];
  total_returned_locations: number;
  continental_us: boolean;
  zoom_on_radius: boolean;
  radius: number;
  radius_center: [number, number];
};

const stateAbbrevToFull = new Map<string, string>([
  ["al", "alabama"],
  ["ak", "alaska"],
  ["az", "arizona"],
  ["ar", "arkansas"],
  ["ca", "california"],
  ["co", "colorado"],
  ["ct", "connecticut"],
  ["de", "delaware"],
  ["fl", "florida"],
  ["ga", "georgia"],
  ["hi", "hawaii"],
  ["id", "idaho"],
  ["il", "illinois"],
  ["in", "indiana"],
  ["ia", "iowa"],
  ["ks", "kansas"],
  ["ky", "kentucky"],
  ["la", "louisiana"],
  ["me", "maine"],
  ["md", "maryland"],
  ["ma", "massachusetts"],
  ["mi", "michigan"],
  ["mn", "minnesota"],
  ["ms", "mississippi"],
  ["mo", "missouri"],
  ["mt", "montana"],
  ["ne", "nebraska"],
  ["nv", "nevada"],
  ["nh", "new hampshire"],
  ["nj", "new jersey"],
  ["nm", "new mexico"],
  ["ny", "new york"],
  ["nc", "north carolina"],
  ["nd", "north dakota"],
  ["oh", "ohio"],
  ["ok", "oklahoma"],
  ["or", "oregon"],
  ["pa", "pennsylvania"],
  ["ri", "rhode island"],
  ["sc", "south carolina"],
  ["sd", "south dakota"],
  ["tn", "tennessee"],
  ["tx", "texas"],
  ["ut", "utah"],
  ["vt", "vermont"],
  ["va", "virginia"],
  ["wa", "washington"],
  ["wv", "west virginia"],
  ["wi", "wisconsin"],
  ["wy", "wyoming"],
  ["dc", "washington district of columbia"],
  ["gu", "guam"],
  ["vg", "british virgin islands"],
]);

let locationCache: Promise<Map<string, [string, string]>> | null = null;
const unknownLocationNames = new Set<string>();
const unknownSearchLocations = new Set<string>();
const usaJobsResponseCache = new Map<string, { expiresAt: number; payload: UsaJobsPayload }>();
const usaJobsCacheTtlMs = Math.max(
  0,
  Number.parseInt(process.env.USAJOBS_CACHE_TTL_MS ?? "120000", 10) || 120000,
);

type UsaJobsPayload = {
  SearchResult?: {
    SearchResultCountAll?: number | string;
    SearchResultItems?: Array<{
      MatchedObjectDescriptor?: {
        PositionID?: string;
        PositionTitle?: string;
        PositionURI?: string;
        OrganizationName?: string;
        DepartmentName?: string;
        PositionLocation?: Array<{ LocationName?: string }>;
        UserArea?: { Details?: { LowGrade?: string; HighGrade?: string } };
      };
    }>;
    UserArea?: { NumberOfPages?: number | string };
  };
};

function cleanupExpiredCacheEntries(now: number): void {
  for (const [key, value] of usaJobsResponseCache.entries()) {
    if (value.expiresAt <= now) {
      usaJobsResponseCache.delete(key);
    }
  }
}

function getStringArray(params: URLSearchParams, key: string): string[] {
  return params.getAll(key).filter((value) => value.trim() !== "");
}

function getBool(params: URLSearchParams, key: string): boolean {
  const value = params.get(key);
  return value === "on" || value === "true" || value === "True";
}

export function parseQuery(params: URLSearchParams): SearchQuery {
  const sortField = (params.get("sort_field") ?? "default").toLowerCase();
  const allowedSortField: SortField = (
    [
      "default",
      "opendate",
      "closedate",
      "jobtitle",
      "salary",
      "location",
      "department",
      "title",
    ] as SortField[]
  ).includes(sortField as SortField)
    ? (sortField as SortField)
    : "default";

  const sortDirection = params.get("sort_direction") === "Desc" ? "Desc" : "Asc";

  return {
    keyword: params.get("keyword") ?? "",
    position_title: params.get("position_title") ?? "",
    hiring_path: getStringArray(params, "hiring_path"),
    pay_grade_low: params.get("pay_grade_low") ?? "",
    pay_grade_high: params.get("pay_grade_high") ?? "",
    organization: getStringArray(params, "organization"),
    job_category_code: params.get("job_category_code") ?? "",
    relocation_indicator: getBool(params, "relocation_indicator"),
    position_schedule_type_code: getStringArray(params, "position_schedule_type_code"),
    location_name: params.get("location_name") ?? "",
    radius: params.get("radius") ?? "",
    continental_us: getBool(params, "continental_us"),
    zoom_on_radius: getBool(params, "zoom_on_radius"),
    sort_field: allowedSortField,
    sort_direction: sortDirection,
    page: params.get("page") ?? "1",
  };
}

async function loadLocations(): Promise<Map<string, [string, string]>> {
  if (locationCache) {
    return locationCache;
  }

  locationCache = (async () => {
    const files = [path.join(process.cwd(), "data", "locations.txt")];
    const map = new Map<string, [string, string]>();

    for (const file of files) {
      const content = await readFile(file, "utf8");
      const lines = content.split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        const [rawName, rawLat, rawLong] = line.split("\t");
        if (!rawName || !rawLat || !rawLong) {
          continue;
        }
        map.set(rawName.trim().toLowerCase(), [rawLat.trim(), rawLong.trim()]);
      }
    }

    return map;
  })();

  return locationCache;
}

function appendIfPresent(url: URL, key: string, value: string): void {
  if (value.trim() !== "") {
    url.searchParams.set(key, value);
  }
}

function appendJoinedIfPresent(url: URL, key: string, values: string[]): void {
  if (values.length > 0) {
    url.searchParams.set(key, values.join(";"));
  }
}

function buildUsaJobsUrl(query: SearchQuery): URL {
  const url = new URL("https://data.usajobs.gov/api/search");

  appendIfPresent(url, "Keyword", query.keyword);
  appendIfPresent(url, "PositionTitle", query.position_title);
  appendJoinedIfPresent(url, "HiringPath", query.hiring_path);
  appendIfPresent(url, "PayGradeLow", query.pay_grade_low);
  appendIfPresent(url, "PayGradeHigh", query.pay_grade_high);
  appendJoinedIfPresent(url, "Organization", query.organization);

  const cleanedSeries = query.job_category_code
    .replaceAll('"', "")
    .replaceAll(";", "")
    .replaceAll(",", "")
    .trim()
    .replaceAll(/\s+/g, ";");
  appendIfPresent(url, "JobCategoryCode", cleanedSeries);

  if (query.relocation_indicator) {
    url.searchParams.set("RelocationIndicator", "True");
  }

  appendJoinedIfPresent(
    url,
    "PositionScheduleTypeCode",
    query.position_schedule_type_code.map((value) => {
      if (value === "ONE") return "1";
      if (value === "TWO") return "2";
      if (value === "THREE") return "3";
      if (value === "FOUR") return "4";
      if (value === "FIVE") return "5";
      return value;
    }),
  );

  appendIfPresent(url, "LocationName", query.location_name);
  appendIfPresent(url, "Radius", query.radius);

  if (query.sort_field !== "default") {
    url.searchParams.set("SortField", query.sort_field);
  }
  url.searchParams.set("SortDirection", query.sort_direction);
  url.searchParams.set("ResultsPerPage", "10");
  url.searchParams.set("Fields", "Min");
  url.searchParams.set("Page", query.page || "1");

  return url;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number.parseInt(value, 10) || 0;
  return 0;
}

function resolveRadiusCenter(
  query: SearchQuery,
  places: Map<string, [string, string]>,
  resolvedLocations: Map<
    string,
    { normalized_name: string; display_name: string; latitude: number; longitude: number }
  >,
): [number, number] {
  const original = query.location_name.trim();
  if (!original) {
    return [0, 0];
  }

  const parts = original.toLowerCase().split(",").map((part) => part.trim());
  const stateCandidate = parts[parts.length - 1];
  const fullState = stateAbbrevToFull.get(stateCandidate);

  let lookupName = original.toLowerCase();
  if (fullState) {
    lookupName = lookupName.replace(new RegExp(`${stateCandidate}$`), fullState);
  } else if (!unknownSearchLocations.has(original)) {
    unknownSearchLocations.add(original);
    logger.warn("search.unknown_search_location", { location: original });
  }

  const resolved = resolvedLocations.get(normalizeLocationName(lookupName));
  if (resolved) {
    return [resolved.latitude, resolved.longitude];
  }

  const center = places.get(lookupName);
  if (center) {
    return [Number.parseFloat(center[0]), Number.parseFloat(center[1])];
  }
  return [0, 0];
}

export async function runSearch(query: SearchQuery): Promise<SearchResult> {
  const apiKey = process.env.USAJOBS_API_KEY ?? "";
  const userAgent = process.env.USAJOBS_USER_AGENT ?? "";
  if (!apiKey || !userAgent) {
    throw new Error("Missing USAJOBS_API_KEY or USAJOBS_USER_AGENT environment variables.");
  }

  const places = await loadLocations();
  const usaJobsUrl = buildUsaJobsUrl(query);
  const cacheKey = usaJobsUrl.toString();
  const now = Date.now();
  cleanupExpiredCacheEntries(now);
  const cacheHit = usaJobsResponseCache.get(cacheKey);

  let payload: UsaJobsPayload;
  if (cacheHit && cacheHit.expiresAt > now) {
    payload = cacheHit.payload;
    logger.info("search.upstream.cache_hit", { page: query.page, url: cacheKey });
  } else {
    const response = await fetch(usaJobsUrl, {
      headers: {
        Host: "data.usajobs.gov",
        "User-Agent": userAgent,
        "Authorization-Key": apiKey,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      throw new Error(`USAJOBS API error (${response.status}): ${detail}`);
    }

    payload = (await response.json()) as UsaJobsPayload;
    if (usaJobsCacheTtlMs > 0) {
      usaJobsResponseCache.set(cacheKey, {
        expiresAt: now + usaJobsCacheTtlMs,
        payload,
      });
    }
    logger.info("search.upstream.cache_miss", {
      page: query.page,
      url: cacheKey,
      ttl_ms: usaJobsCacheTtlMs,
    });
  }

  const searchResult = payload.SearchResult;
  const items = searchResult?.SearchResultItems ?? [];
  const uniqueLocations = new Set<string>();
  const rawLocationNames = new Set<string>();
  for (const item of items) {
    const descriptor = item.MatchedObjectDescriptor ?? {};
    for (const loc of descriptor.PositionLocation ?? []) {
      const name = asString(loc.LocationName);
      if (name) {
        rawLocationNames.add(name);
      }
    }
  }

  const radiusLookupCandidate = query.location_name.trim();
  if (radiusLookupCandidate) {
    rawLocationNames.add(radiusLookupCandidate);
  }

  let resolvedLocations = new Map<
    string,
    { normalized_name: string; display_name: string; latitude: number; longitude: number }
  >();
  try {
    resolvedLocations = await fetchResolvedLocationsByNames(Array.from(rawLocationNames));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    logger.warn("supabase.fetch_resolved_locations.failed", { error: message });
  }

  const unknownNamesToPersist: string[] = [];
  const positions: Position[] = items.map((item) => {
    const descriptor = item.MatchedObjectDescriptor ?? {};
    const locations: Location[] = (descriptor.PositionLocation ?? []).map((loc) => {
      const name = asString(loc.LocationName);
      uniqueLocations.add(name);
      const resolved = resolvedLocations.get(normalizeLocationName(name));
      if (resolved) {
        return {
          name,
          latitude: String(resolved.latitude),
          longitude: String(resolved.longitude),
          found: true,
        };
      }

      const mapped = places.get(name.toLowerCase());
      if (mapped) {
        return {
          name,
          latitude: mapped[0],
          longitude: mapped[1],
          found: true,
        };
      }

      if (name && !unknownLocationNames.has(name)) {
        unknownLocationNames.add(name);
        logger.warn("search.unknown_result_location", { location: name });
      }
      if (name) {
        unknownNamesToPersist.push(name);
      }

      return {
        name,
        latitude: "39.833333",
        longitude: "-98.583333",
        found: false,
      };
    });

    return {
      title: asString(descriptor.PositionTitle),
      url: asString(descriptor.PositionURI),
      id: asString(descriptor.PositionID),
      locations,
      orginization: asString(descriptor.OrganizationName),
      department: asString(descriptor.DepartmentName),
      low_grade: asString(descriptor.UserArea?.Details?.LowGrade),
      high_grade: asString(descriptor.UserArea?.Details?.HighGrade),
    };
  });

  const result: SearchResult = {
    total_search_results: asNumber(searchResult?.SearchResultCountAll),
    current_page: Number.parseInt(query.page, 10) || 1,
    number_of_pages: asNumber(searchResult?.UserArea?.NumberOfPages),
    positions,
    total_returned_locations: uniqueLocations.size,
    continental_us: query.continental_us,
    zoom_on_radius: query.zoom_on_radius,
    radius: Number.parseInt(query.radius, 10) || 0,
    radius_center: resolveRadiusCenter(query, places, resolvedLocations),
  };

  await upsertUnknownLocations(unknownNamesToPersist);

  return result;
}
