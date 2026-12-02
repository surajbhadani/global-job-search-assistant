# Global Job Search Assistant

A small human-in-the-loop job search app. Enter one or more roles, an optional country/location and skills, and a recency window to search public job feeds. Open listings on the original site and apply there after reviewing the details.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open <http://localhost:3000>. For development with automatic server restarts, run `npm run dev`.

## Job sources

- **Arbeitnow** — public job-board feed; role, location, keyword and date filtering happens in this app.
- **Remotive** — public remote-jobs API; searched for each role.
- **Himalayas** — public remote-jobs API; searched for each role.
- **Adzuna** — optional country-specific aggregator API. Register for credentials and configure `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`; the app enables it when a supported country is selected. `ADZUNA_COUNTRY` (two-letter code) can override country detection.

These sources do not cover every portal, and remote feeds do not represent on-site roles. Feed coverage, freshness, locations, rate limits and availability vary. Listings without a posting date are retained because their freshness cannot be determined. Results are cached for five minutes. Respect provider terms and attribution requirements; this app does not scrape job portals.

## Application queue

Select listings to build an application queue, choose a resume file, open application pages one at a time, and download a CSV checklist. The resume stays in your browser and is not uploaded. Attach it on each employer’s application page, review the application, and submit it yourself. Portals have different forms and controls; this app cannot safely or reliably bulk-submit applications or attach a resume across unrelated sites.

## Configuration

Set `PORT` to change the server port. Optional Adzuna credentials must be configured as environment variables on the machine running the app; do not commit secrets. Example:

```bash
export ADZUNA_APP_ID="your-app-id"
export ADZUNA_APP_KEY="your-app-key"
npm start
```

