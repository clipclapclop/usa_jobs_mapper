import { NextRequest, NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { parseQuery, runSearch } from "@/lib/usajobs";

function formDataToParams(formData: FormData): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of formData.entries()) {
    params.append(key, String(value));
  }
  return params;
}

export async function GET(request: NextRequest) {
  const start = Date.now();
  try {
    const query = parseQuery(request.nextUrl.searchParams);
    const results = await runSearch(query);
    logger.info("search.request.completed", {
      method: "GET",
      duration_ms: Date.now() - start,
      page: query.page,
      total_results: results.total_search_results,
      returned_jobs: results.positions.length,
      returned_locations: results.total_returned_locations,
    });
    return NextResponse.json(results);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown search error";
    logger.error("search.request.failed", {
      method: "GET",
      duration_ms: Date.now() - start,
      error: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const start = Date.now();
  try {
    const formData = await request.formData();
    const query = parseQuery(formDataToParams(formData));
    const results = await runSearch(query);
    logger.info("search.request.completed", {
      method: "POST",
      duration_ms: Date.now() - start,
      page: query.page,
      total_results: results.total_search_results,
      returned_jobs: results.positions.length,
      returned_locations: results.total_returned_locations,
    });
    return NextResponse.json(results);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown search error";
    logger.error("search.request.failed", {
      method: "POST",
      duration_ms: Date.now() - start,
      error: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
