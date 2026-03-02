import { revalidatePath } from "next/cache";

import {
  deleteUnknownLocation,
  listUnknownLocations,
  resolveUnknownLocation,
} from "@/lib/supabaseAdmin";

async function handleResolve(formData: FormData) {
  "use server";
  const normalizedName = String(formData.get("normalized_name") ?? "");
  const displayName = String(formData.get("display_name") ?? "");
  const latitude = Number.parseFloat(
    String(formData.get("latitude") ?? formData.get("mlat") ?? ""),
  );
  const longitude = Number.parseFloat(
    String(formData.get("longitude") ?? formData.get("mlon") ?? ""),
  );

  if (!normalizedName || !displayName || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return;
  }

  await resolveUnknownLocation(normalizedName, displayName, latitude, longitude);
  revalidatePath("/admin/unknown-locations");
}

async function handleDelete(formData: FormData) {
  "use server";
  const normalizedName = String(formData.get("normalized_name") ?? "");
  if (!normalizedName) {
    return;
  }
  await deleteUnknownLocation(normalizedName);
  revalidatePath("/admin/unknown-locations");
}

export const dynamic = "force-dynamic";

export default async function UnknownLocationsAdminPage() {
  const rows = await listUnknownLocations(500);

  return (
    <main style={{ padding: "1rem" }}>
      <h1>Unknown Locations</h1>
      <p>Resolve with coordinates to save into the DB override layer, or delete from queue.</p>
      <p>Total rows: {rows.length}</p>
      <div style={{ overflowX: "auto" }}>
        <table className="table table-striped">
          <thead>
            <tr>
              <th>Location</th>
              <th>Count</th>
              <th>First Seen</th>
              <th>Last Seen</th>
              <th>Resolve</th>
              <th>Delete</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.normalized_name}>
                <td>{row.display_name}</td>
                <td>{row.seen_count}</td>
                <td>{new Date(row.first_seen_at).toLocaleString()}</td>
                <td>{new Date(row.last_seen_at).toLocaleString()}</td>
                <td>
                  <form action={handleResolve} style={{ display: "flex", gap: "0.5rem", minWidth: "360px" }}>
                    <input type="hidden" name="normalized_name" value={row.normalized_name} />
                    <input type="hidden" name="display_name" value={row.display_name} />
                    <input
                      name="mlat"
                      type="number"
                      step="any"
                      placeholder="lat"
                      aria-label={`Latitude for ${row.display_name}`}
                    />
                    <input
                      name="mlon"
                      type="number"
                      step="any"
                      placeholder="lng"
                      aria-label={`Longitude for ${row.display_name}`}
                    />
                    <button
                      className="btn btn-sm btn-warning"
                      type="submit"
                      formAction="https://www.openstreetmap.org/"
                      formMethod="get"
                      formTarget="_blank"
                    >
                      Map
                    </button>
                    <button className="btn btn-sm btn-primary" type="submit">
                      Add
                    </button>
                  </form>
                </td>
                <td>
                  <form action={handleDelete}>
                    <input type="hidden" name="normalized_name" value={row.normalized_name} />
                    <button className="btn btn-sm btn-danger" type="submit">
                      Delete
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
