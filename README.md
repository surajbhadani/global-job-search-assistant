# Global Job Search Assistant

A small human-in-the-loop job search app. Enter a role, optional country/location and skills, and a recency window to search public job feeds. Open listings on the original site and apply there after reviewing the details.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open <http://localhost:3000>. For development with automatic server restarts, run `npm run dev`.

## Current sources and limitations

- **Arbeitnow Job Board API** — public feed; the app filters its returned listings by role, location, keywords and posting date.
- **Remotive API** — public remote-jobs feed; the app searches it by role and filters the results locally.

This is not an exhaustive search of every job portal. Feed coverage, freshness, location data, and API availability vary. Listings without a posting date are retained because their freshness cannot be determined. Search results are cached for five minutes. No account credentials or resume are collected, and the app does not submit applications automatically.

## Configuration

Set `PORT` to change the local server port. No API keys are required for the currently configured sources.

## Next steps

Additional compliant public APIs/feeds can be added as provider adapters in `server.mjs`. Respect each provider’s terms, rate limits, and attribution requirements; do not scrape sites or automate submissions where prohibited.
