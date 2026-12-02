# Global Job Search Assistant

A privacy-conscious, human-in-the-loop job search app. Search public job feeds and official company career-board APIs, match roles against resume skills, save searches, track applications, and open LinkedIn’s official job search. Applications and outreach remain under your control: the app does not auto-apply, scrape LinkedIn, or send bulk email.

> **Status:** Personal-use MVP. This project is not affiliated with LinkedIn or any job board. Job feed coverage is limited to configured sources and is not exhaustive. Contributions and feedback are welcome.

![Conceptual interface preview](docs/demo-preview.svg)

*Conceptual preview of the app’s workflow, not a screenshot of a live search or a guarantee of available jobs.*

## What it can do

- **Search with a resume:** Select a PDF, DOCX, or TXT resume. Supported text is extracted in your browser and used to suggest role titles and skills, then the app searches for matching openings. The file contents are not sent to this app’s server. Scanned PDFs without selectable text need OCR first.
- **Search manually:** Add multiple role titles and skills, set location and posting recency, then search.
- **Search public feeds:** Arbeitnow, Remotive, and Himalayas. Remotive and Himalayas focus on remote work; availability and location metadata vary by source.
- **Search company career boards:** Configure official public Greenhouse, Lever, Ashby, or SmartRecruiters board slugs. This queries those companies’ published ATS feeds; it does not crawl arbitrary career pages. You can configure up to 12 boards in the browser.
- **Optional US federal jobs:** Enable USAJOBS after configuring a free API key and registered email on the server.
- **Filter results:** Location, posting age, minimum salary, seniority, and workplace type when feeds provide the relevant information. Unknown metadata is kept rather than treated as a definite match or mismatch.
- **Compare resume skills:** Each result can show the detected resume skills that occur in the listing text. This is a simple text-overlap hint, not an AI assessment or a prediction of hiring success.
- **Save searches and track applications:** Saved searches, board configuration, and application statuses are stored in the browser’s local storage on that device.
- **Opt-in alerts:** Periodically refresh while the app page stays open and optionally use browser notifications. This is not a background service; notifications require browser permission.
- **Use LinkedIn directly:** Open LinkedIn’s official Jobs search page with the current role/location. This app does not import LinkedIn results or automate LinkedIn activity.
- **Prepare, don’t submit:** Open application pages, keep a checklist, and manage statuses. Review every application and attach your resume on the employer’s own site.

## Quick start

Requires Node.js 20 or newer.

```bash
git clone https://github.com/surajbhadani/global-job-search-assistant.git
cd global-job-search-assistant
git checkout feature/global-job-search-mvp
npm install
npm start
```

Open <http://localhost:3000>. Stop the server with `Ctrl+C`. For automatic server restarts during development, use `npm run dev`.

If you already cloned the repository, update the feature branch first:

```bash
git checkout feature/global-job-search-mvp
git pull
npm install
npm start
```

The repository may be private unless its owner changes the GitHub visibility. If `git clone` asks you to authenticate, sign in with an account that has repository access.

## Configure company boards

In **Company career boards**, select the provider, enter the board slug/company identifier supplied by that company’s careers site, and optionally enter its display name. The app supports these public board endpoints:

| Provider | Public board feed pattern |
| --- | --- |
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{board}/jobs` |
| Lever | `api.lever.co/v0/postings/{site}?mode=json` |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{board}` |
| SmartRecruiters | `api.smartrecruiters.com/v1/companies/{company}/postings` |

These are per-company feeds, not global aggregators. A board must be public and use the selected provider. Some employers use different ATS products or custom sites.

## Optional USAJOBS setup

Request credentials through the [USAJOBS Developer Portal](https://developer.usajobs.gov/). Set the API key and the email associated with your registration in the environment where the server runs; do not commit secrets to Git:

```bash
export USAJOBS_API_KEY="your-api-key"
export USAJOBS_EMAIL="you@example.com"
npm start
```

On Windows PowerShell, use `$env:USAJOBS_API_KEY="your-api-key"` and `$env:USAJOBS_EMAIL="you@example.com"` before starting the server.

## Data, privacy, and limitations

- Resume text extraction occurs in the browser. PDF.js and Mammoth are loaded from public CDNs for PDF and DOCX parsing. The selected resume file for application tracking is not uploaded or automatically attached.
- Saved searches, configured company boards, and tracked application statuses use browser `localStorage`; they are not synchronized to an account or backed up. Anyone using the same browser profile may be able to access them.
- The server requests selected public provider feeds and caches results in memory for five minutes. It does not crawl arbitrary career sites.
- Job sources have different coverage, rate limits, fields, and update schedules. A search result is not a complete list of open roles. Always confirm an opening on the employer’s official page.
- Salary, seniority, remote status, and posting date are unavailable or inconsistent for some listings. Filters cannot infer missing facts reliably.
- Search alerts run only while the browser page is open. The app does not send email alerts.
- LinkedIn does not expose a general public API for searching all member-facing jobs. The app links to LinkedIn rather than scraping it or automating an account.
- This project does not send resumes to HR, auto-submit applications, or bulk-email recipients. Verify contacts and apply through official channels.
- Adzuna, Jooble, and Careerjet are not currently integrated. There is no API-key configuration for them in this version.

## Demo materials

- [Conceptual interface preview](docs/demo-preview.svg) — an illustrative workflow image, not captured application output.
- [Short demo recording script](docs/demo-script.md) — a simple walkthrough for recording a real screen capture after running the app.

A real screenshot or video should be recorded against a running instance with representative, current results. Please do not present the conceptual preview as a live screenshot or imply sample listings are real.

## Contributing

Issues and pull requests are welcome. Useful contributions include provider reliability, tests and fixtures for public feeds, accessible UI improvements, documentation, and privacy/security reviews. Please respect each provider’s terms, published rate limits, attribution requirements, and users’ personal data. Never commit API keys, resumes, or other secrets.

## License

No license has been selected yet. Unless a license is added, standard copyright applies; please open an issue before redistributing or reusing this code.
