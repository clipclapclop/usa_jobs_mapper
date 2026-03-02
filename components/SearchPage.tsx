"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { LeafletMap } from "@/components/LeafletMap";
import { hiringPathOptions, organizationOptions, scheduleOptions, sortFieldOptions } from "@/lib/options";
import type { SearchResult } from "@/lib/usajobs";

type SearchPageProps = {
  initialQueryString?: string;
  initialValues: {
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
    sort_field: string;
    sort_direction: "Asc" | "Desc";
    page: string;
  };
};

const initialResult: SearchResult = {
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

function setFormPage(form: HTMLFormElement, page: number): void {
  const pageInput = form.elements.namedItem("page");
  if (pageInput instanceof HTMLInputElement) {
    pageInput.value = String(page);
  }
}

function ensureRadiusDefault(form: HTMLFormElement): void {
  const locationInput = form.elements.namedItem("location_name");
  const radiusInput = form.elements.namedItem("radius");
  if (!(locationInput instanceof HTMLInputElement) || !(radiusInput instanceof HTMLInputElement)) {
    return;
  }

  if (locationInput.value.trim() === "") {
    radiusInput.value = "";
  } else if (radiusInput.value.trim() === "") {
    radiusInput.value = "25";
  }
}

function toSearchParams(formData: FormData): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of formData.entries()) {
    params.append(key, String(value));
  }
  return params;
}

export function SearchPage({ initialQueryString = "", initialValues }: SearchPageProps) {
  const [searchResult, setSearchResult] = useState<SearchResult>(initialResult);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [queryString, setQueryString] = useState(initialQueryString);
  const [shareStatus, setShareStatus] = useState("");
  const didRunInitialQuery = useRef(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  const runQuery = useCallback(async (form: HTMLFormElement) => {
    ensureRadiusDefault(form);
    const formData = new FormData(form);
    const params = toSearchParams(formData);
    const nextQuery = params.toString();
    setQueryString(nextQuery);
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });

    setLoading(true);
    setError("");

    const response = await fetch("/api/search", {
      method: "POST",
      body: formData,
    });
    const payload = (await response.json()) as SearchResult & { error?: string };
    setLoading(false);

    if (!response.ok) {
      setError(payload.error ?? "Search failed.");
      return;
    }

    setSearchResult(payload);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pathname, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setFormPage(form, 1);
    await runQuery(form);
  };

  const withPage = async (form: HTMLFormElement, page: number) => {
    setFormPage(form, page);
    await runQuery(form);
  };

  const copyShareLink = async () => {
    const suffix = queryString ? `?${queryString}` : "";
    const href = typeof window !== "undefined" ? `${window.location.origin}${pathname}${suffix}` : `${pathname}${suffix}`;
    try {
      await navigator.clipboard.writeText(href);
      setShareStatus("Share link copied.");
    } catch {
      setShareStatus("Unable to copy link.");
    }
  };

  useEffect(() => {
    if (!initialQueryString || didRunInitialQuery.current || !formRef.current) {
      return;
    }
    didRunInitialQuery.current = true;
    void runQuery(formRef.current);
  }, [initialQueryString, runQuery]);

  return (
    <>
      <nav className="navbar">
        <div className="container-xl nav-inner">
          <div>
            <Link href="/" className="h1 mapper">
              USAJOBSmapper
            </Link>{" "}
            <p className="intro">
              (job search results from{" "}
              <a href="https://www.usajobs.gov/" className="link-style">
                USAJOBS
              </a>{" "}
              , conveniently mapped)
            </p>
          </div>
          <div>
            <Link href="/notes" className="h2 link-style note-link">
              Notes
            </Link>
          </div>
        </div>
      </nav>

      <div className="container-xl my-4">
        <form
          id="search_form"
          name="search_form"
          ref={formRef}
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="row">
            <div className="col-lg-8 dropdown">
              <h2 className="h3 field-label" title="More words yields fewer results.">
                Keywords:
              </h2>
              <input type="text" className="form-control" name="keyword" defaultValue={initialValues.keyword} />
            </div>
            <div className="col-lg-4 dropdown">
              <h2 className="h3 field-label" title="More words yields more results.">
                Position Title:
              </h2>
              <input
                type="text"
                className="form-control"
                name="position_title"
                defaultValue={initialValues.position_title}
              />
            </div>
          </div>

          <div className="row">
            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title="More selections yields more results. Select as few or as many as you want."
              >
                Hiring Path:
              </h2>
              <select className="form-select" multiple name="hiring_path" defaultValue={initialValues.hiring_path}>
                {hiringPathOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title="Enter the lowest and/or highest acceptable grade. More entries yields fewer results."
              >
                Grade:
              </h2>
              <div className="row">
                <div className="col-lg-6">
                  <h3 className="h5">Lowest Grade:</h3>
                </div>
                <div className="col-lg-6">
                  <h3 className="h5">Highest Grade:</h3>
                </div>
              </div>
              <div className="row">
                <div className="col-lg-6">
                  <input
                    type="number"
                    step="1"
                    className="form-control"
                    name="pay_grade_low"
                    defaultValue={initialValues.pay_grade_low}
                  />
                </div>
                <div className="col-lg-6">
                  <input
                    type="number"
                    step="1"
                    className="form-control"
                    name="pay_grade_high"
                    defaultValue={initialValues.pay_grade_high}
                  />
                </div>
              </div>
            </div>

            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title="More selections yields more results. Select as few or as many as you want."
              >
                Department &amp; Agency:
              </h2>
              <select className="form-select" multiple name="organization" defaultValue={initialValues.organization}>
                {organizationOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title='Enter as many 4 digit codes as desired. Ex. "0025 8602" for Park Ranger and/or Aircraft Engine Mechanic jobs.'
              >
                Series:
              </h2>
              <input
                type="text"
                className="form-control"
                name="job_category_code"
                defaultValue={initialValues.job_category_code}
              />
            </div>
          </div>

          <div className="row">
            <div className="col-lg-3">
              <h2 className="h3">Offers Relocation Assistance:</h2>
              <input
                className="form-check-input"
                type="checkbox"
                value="True"
                name="relocation_indicator"
                defaultChecked={initialValues.relocation_indicator}
              />
              <label className="form-check-label">Yes</label>
            </div>
            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title="More selections yields more results. Select as few or as many as you want."
              >
                Work Schedule:
              </h2>
              <select
                className="form-select"
                multiple
                name="position_schedule_type_code"
                defaultValue={initialValues.position_schedule_type_code}
              >
                {scheduleOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-lg-3 dropdown">
              <h2
                className="h3 field-label"
                title="Should be in format: Seattle, WA. Multiple locations should be semi-colon delimited."
              >
                Location:
              </h2>
              <input
                type="text"
                className="form-control"
                name="location_name"
                id="location_name"
                defaultValue={initialValues.location_name}
              />
            </div>
            <div className="col-lg-3 dropdown">
              <h2 className="h3 field-label" title="Radius in miles. If Location is entered, default is 25.">
                Radius:
              </h2>
              <input
                type="number"
                className="form-control"
                name="radius"
                id="radius"
                defaultValue={initialValues.radius}
              />
            </div>
          </div>

          <div className="row">
            <input type="text" name="page" defaultValue={initialValues.page || "1"} hidden />
            <input type="text" name="number-of-pages" value={searchResult.number_of_pages} readOnly hidden />
            <div className="col-lg-1 action-buttons">
              <button style={{ marginBottom: "5px" }} className="btn btn-primary btn-sm" type="submit">
                Search
              </button>
              <Link href="/" className="btn btn-primary btn-sm">
                Reset
              </Link>
            </div>

            <div className="col-lg-3">
              <input
                className="form-check-input"
                type="checkbox"
                value="True"
                name="continental_us"
                defaultChecked={initialValues.continental_us}
              />
              <label className="form-check-label">Only Show Continental US</label>
              <br />
              <input
                className="form-check-input"
                type="checkbox"
                value="on"
                name="zoom_on_radius"
                defaultChecked={initialValues.zoom_on_radius}
              />
              <label className="form-check-label">Zoom to fit Location and Radius</label>
            </div>

            <div className="col-lg-3">
              <select className="form-select" name="sort_field" defaultValue={initialValues.sort_field || "default"}>
                {sortFieldOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
              <h3 className="h5">Sort Order:</h3>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name="sort_direction"
                  value="Asc"
                  defaultChecked={initialValues.sort_direction !== "Desc"}
                />
                <label className="form-check-label">Ascending</label>
              </div>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name="sort_direction"
                  value="Desc"
                  defaultChecked={initialValues.sort_direction === "Desc"}
                />
                <label className="form-check-label">Descending</label>
              </div>
            </div>

            <div className="col-lg-4">
              Number of returned &amp; mapped jobs: <span>{searchResult.positions.length}</span>
              <br />
              Number of returned &amp; mapped locations: <span>{searchResult.total_returned_locations}</span>
              <br />
              Total search results: <span>{searchResult.total_search_results}</span>
              <br />
              <button type="button" className="btn btn-sm btn-link location-link" onClick={() => void copyShareLink()}>
                Copy Share Link
              </button>
              {shareStatus ? (
                <>
                  <br />
                  <small>{shareStatus}</small>
                </>
              ) : null}
              <br />
              <small>*Sometimes jobs have multiple locations.</small>
            </div>
          </div>

          {error ? <p className="search-error">{error}</p> : null}

          <div id="map_holder">
            <LeafletMap
              positions={searchResult.positions}
              continentalUs={searchResult.continental_us}
              zoomOnRadius={searchResult.zoom_on_radius}
              radius={searchResult.radius}
              radiusCenter={searchResult.radius_center}
              queryString={queryString}
            />
            <div className="button-group">
              Page:
              <input
                type="button"
                className="btn btn-sm btn-link"
                value="<<"
                onClick={(event) => {
                  const form = (event.currentTarget.form ?? document.getElementById("search_form")) as
                    | HTMLFormElement
                    | null;
                  if (!form || searchResult.current_page <= 1 || loading) return;
                  void withPage(form, 1);
                }}
              />
              <input
                type="button"
                className="btn btn-sm btn-link"
                value="<"
                onClick={(event) => {
                  const form = (event.currentTarget.form ?? document.getElementById("search_form")) as
                    | HTMLFormElement
                    | null;
                  if (!form || searchResult.current_page <= 1 || loading) return;
                  void withPage(form, searchResult.current_page - 1);
                }}
              />
              <span>{searchResult.current_page}</span>
              <input
                type="button"
                className="btn btn-sm btn-link"
                value=">"
                onClick={(event) => {
                  const form = (event.currentTarget.form ?? document.getElementById("search_form")) as
                    | HTMLFormElement
                    | null;
                  if (!form || searchResult.current_page >= searchResult.number_of_pages || loading) return;
                  void withPage(form, searchResult.current_page + 1);
                }}
              />
              <input
                type="button"
                className="btn btn-sm btn-link"
                value=">>"
                onClick={(event) => {
                  const form = (event.currentTarget.form ?? document.getElementById("search_form")) as
                    | HTMLFormElement
                    | null;
                  if (!form || searchResult.current_page >= searchResult.number_of_pages || loading) return;
                  void withPage(form, searchResult.number_of_pages);
                }}
              />
              of: <span>{searchResult.number_of_pages}</span>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
