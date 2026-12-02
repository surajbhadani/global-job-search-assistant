# Global Job Search Assistant

A small human-in-the-loop job search app. Choose resume search or enter role/skill terms manually, set a location and recency window, then search the configured public job feeds. Listings open on the original site for you to review and apply.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open <http://localhost:3000>. For development with automatic server restarts, run `npm run dev`.

## Search modes

- **Search with my resume:** Select a PDF, DOCX, or TXT file and click **Search jobs from resume**. The app extracts text in your browser, detects likely job titles and supported skills, and immediately searches feeds using those detected terms. The detected terms are shown with results. This is heuristic matching—not an AI assessment—and may miss terms. Scanned PDFs without selectable text need OCR. Your resume is not sent to the app server. PDF.js and Mammoth are loaded from their public CDNs to read supported formats.
- **Search manually:** Add up to ten job role chips and optional comma-separated skills, then search. Listings may match any role and any one supplied skill.

## Job sources

- **Arbeitnow** — public job-board feed; role, location, keyword and date filtering happens in this app.
- **Remotive** — public remote-jobs API; searched for each role.
- **Himalayas** — public remote-jobs API; searched for each role.
- **Adzuna** — optional country-specific aggregator API. Register for credentials and configure `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`; the app enables it when a supported country is selected. `ADZUNA_COUNTRY` (two-letter code) can override country detection.

These sources do not cover every portal, and remote feeds do not represent on-site roles. Feed coverage, freshness, locations, rate limits and availability vary. Listings without a posting date are retained because their freshness cannot be determined. Results are cached for five minutes. Respect provider terms and attribution requirements; this app does not scrape job portals.

## Applications and outreach

Select listings to build an application queue, choose a resume, open application pages one at a time, and download a CSV checklist. The resume stays in your browser and is not uploaded. Attach it on each employer’s application page and submit applications yourself.

Each listing has **Copy email draft**, which copies an individual outreach message with the job link. The app does not search for HR email addresses, distribute your resume, or send bulk emails. Verify the recipient through the employer’s official website and attach the resume yourself. This protects your personal data and avoids unsolicited mass emailing.

## Configuration

Set `PORT` to change the local server port. Optional Adzuna credentials must be configured as environment variables on the machine running the app; do not commit secrets. Example:

```bash
export ADZUNA_APP_ID="your-app-id"
export ADZUNA_APP_KEY="your-app-key"
npm start
```
