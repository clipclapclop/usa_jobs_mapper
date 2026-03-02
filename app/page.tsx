import { SearchPage } from "@/components/SearchPage";

type HomeProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function getStringArray(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }
  return value ? [value] : [];
}

function getBool(value: string | string[] | undefined): boolean {
  const single = getString(value);
  return single === "on" || single === "True" || single === "true";
}

export default async function Home({ searchParams }: HomeProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolved)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
    } else if (value) {
      params.set(key, value);
    }
  }

  return (
    <SearchPage
      initialQueryString={params.toString()}
      initialValues={{
        keyword: getString(resolved.keyword),
        position_title: getString(resolved.position_title),
        hiring_path: getStringArray(resolved.hiring_path),
        pay_grade_low: getString(resolved.pay_grade_low),
        pay_grade_high: getString(resolved.pay_grade_high),
        organization: getStringArray(resolved.organization),
        job_category_code: getString(resolved.job_category_code),
        relocation_indicator: getBool(resolved.relocation_indicator),
        position_schedule_type_code: getStringArray(resolved.position_schedule_type_code),
        location_name: getString(resolved.location_name),
        radius: getString(resolved.radius),
        continental_us: getBool(resolved.continental_us),
        zoom_on_radius: getBool(resolved.zoom_on_radius),
        sort_field: getString(resolved.sort_field) || "default",
        sort_direction: getString(resolved.sort_direction) === "Desc" ? "Desc" : "Asc",
        page: getString(resolved.page) || "1",
      }}
    />
  );
}
