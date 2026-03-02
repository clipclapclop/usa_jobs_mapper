"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { LeafletMap } from "@/components/LeafletMap";
import type { SearchResult } from "@/lib/usajobs";

type JobLocationsPageProps = {
  jobId: string;
  params: URLSearchParams;
};

const emptyResult: SearchResult = {
  total_search_results: 0,
  current_page: 1,
  number_of_pages: 0,
  positions: [],
  total_returned_locations: 0,
  continental_us: false,
  zoom_on_radius: false,
  radius: 0,
  radius_center: [0, 0],
};

function mapHeight(): number {
  if (typeof navigator === "undefined") return 900;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|Windows Phone/i.test(navigator.userAgent) ? 500 : 900;
}

export function JobLocationsPage({ jobId, params }: JobLocationsPageProps) {
  const [result, setResult] = useState<SearchResult>(emptyResult);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const queryString = useMemo(() => params.toString(), [params]);
  const height = useMemo(() => mapHeight(), []);

  useEffect(() => {
    let active = true;
    const fetchResult = async () => {
      setLoading(true);
      const response = await fetch(`/api/search?${queryString}`, { method: "GET" });
      const payload = (await response.json()) as SearchResult & { error?: string };
      if (!active) return;

      if (!response.ok) {
        setError(payload.error ?? "Unable to load job locations.");
        setLoading(false);
        return;
      }

      const position = payload.positions.find((entry) => entry.id === jobId);
      if (!position) {
        setError("Job was not found in current query results.");
        setLoading(false);
        return;
      }

      setResult({
        ...payload,
        positions: [position],
      });
      setLoading(false);
    };

    void fetchResult();
    return () => {
      active = false;
    };
  }, [jobId, queryString]);

  return (
    <>
      <nav className="navbar">
        <div className="container-xl nav-inner">
          <div>
            <Link href="/" className="h1 mapper">
              USAJOBSmapper
            </Link>
          </div>
          <div>
            <Link href="/notes" className="h2 link-style note-link">
              Notes
            </Link>
          </div>
        </div>
      </nav>
      <div className="container-xl my-4">
        {error ? <p className="search-error">{error}</p> : null}
        {loading ? <p>Loading...</p> : null}
        <LeafletMap
          positions={result.positions}
          continentalUs={result.continental_us}
          zoomOnRadius={result.zoom_on_radius}
          radius={result.radius}
          radiusCenter={result.radius_center}
          mapHeight={height}
          queryString={queryString}
        />
      </div>
    </>
  );
}
