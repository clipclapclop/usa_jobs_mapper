import { NextRequest, NextResponse } from "next/server";

import { parseQuery, runSearch } from "@/lib/usajobs";

function formDataToParams(formData: FormData): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of formData.entries()) {
    params.append(key, String(value));
  }
  return params;
}

export async function GET(request: NextRequest) {
  try {
    const query = parseQuery(request.nextUrl.searchParams);
    const results = await runSearch(query);
    return NextResponse.json(results);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown search error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const query = parseQuery(formDataToParams(formData));
    const results = await runSearch(query);
    return NextResponse.json(results);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown search error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

