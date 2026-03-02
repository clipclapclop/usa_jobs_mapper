# USAJOBSmapper (Next.js Port)

This is a Next.js recreation of `clipclapclop/usajobsmapper` with the same core functionality:

- USAJobs API search form
- mapped job locations with Leaflet/OpenStreetMap
- pagination
- radius + center marker behavior
- unknown-location fallback marker behavior
- "See all locations" per job in a new tab

## Environment

Create `.env.local`:

```bash
USAJOBS_API_KEY=your_api_key
USAJOBS_USER_AGENT=your_email@example.com
```

Both values are required by `data.usajobs.gov`.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Data Files

This app loads coordinates from:

- `data/locations.txt`
- `data/added_locations.txt`

Unknown locations are logged server-side with in-memory deduping (Vercel-safe, no file writes required).
