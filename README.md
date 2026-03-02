# USAJOBSmapper (Next.js Port)

This is a Next.js recreation of `clipclapclop/usajobsmapper` with the same core functionality:

- USAJobs API search form
- mapped job locations with Leaflet/OpenStreetMap
- pagination
- radius + center marker behavior
- unknown-location fallback marker behavior
- "See all locations" per job in a new tab
- Supabase-backed unknown location queue + admin resolution page

## Environment

Create `.env.local`:

```bash
USAJOBS_API_KEY=your_api_key
USAJOBS_USER_AGENT=your_email@example.com
USAJOBS_CACHE_TTL_MS=120000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
ADMIN_BASIC_USER=your_admin_username
ADMIN_BASIC_PASSWORD=your_admin_password
```

Both values are required by `data.usajobs.gov`.

## Supabase Setup (Point 4)

1. Open Supabase SQL Editor for your project.
2. Run the SQL in [supabase/schema.sql](C:\Users\Chad DeRosier\Documents\nextjs\usa_jobs_mapper\supabase\schema.sql).
3. Start the app and search as normal. Unknown locations will be upserted into `unknown_locations`.
4. Visit `/admin/unknown-locations` and log in with `ADMIN_BASIC_USER` / `ADMIN_BASIC_PASSWORD`.
5. For each unknown:
- `Add`: save lat/lng into `resolved_locations` and remove from unknown queue
- `Delete`: remove from unknown queue

## Supabase Backup

> npm run backup:supabase

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Location Source

Runtime location lookup is now DB-only via Supabase `resolved_locations`.

The `data/*.txt` files are migration artifacts only, used by import scripts.

## One-Time Import from `added_locations.txt`

After running the schema, import legacy additions:

```bash
npm run import:added-locations
```

This upserts `data/added_locations.txt` rows into `resolved_locations`.

## Stopgap Migration Flow (Recommended)

If you want to minimize manual coordinate entry during migration:

1. Import both baseline + additions into DB:

```bash
npm run import:all-locations
```

2. Remove unknown queue rows that now exist in `resolved_locations`:

```bash
npm run reconcile:unknown-locations
```

After this, admin manual `Add` is only needed for true leftovers.

## Backups

Create a timestamped local backup from Supabase using `.env` credentials:

```bash
npm run backup:supabase
```

Output goes to:

- `backups/supabase-YYYYMMDD-HHMMSS/resolved_locations.csv`
- `backups/supabase-YYYYMMDD-HHMMSS/unknown_locations.csv`
- `backups/supabase-YYYYMMDD-HHMMSS/manifest.json`
