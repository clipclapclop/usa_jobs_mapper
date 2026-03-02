import { JobLocationsPage } from "@/components/JobLocationsPage";

type JobPageProps = {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function JobPage({ params, searchParams }: JobPageProps) {
  const { jobId } = await params;
  const resolvedSearchParams = await searchParams;
  const urlParams = new URLSearchParams();

  for (const [key, value] of Object.entries(resolvedSearchParams)) {
    if (key === "focusRadius") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        urlParams.append(key, item);
      }
    } else if (value) {
      urlParams.set(key, value);
    }
  }

  if (resolvedSearchParams.focusRadius === "true") {
    urlParams.set("zoom_on_radius", "on");
  }

  return <JobLocationsPage jobId={jobId} queryString={urlParams.toString()} />;
}
