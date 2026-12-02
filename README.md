# Global Job Search Assistant

A human-in-the-loop job finder using public APIs and official company ATS boards. Run with Node.js 20+: `npm install && npm start`, then open http://localhost:3000.

## Sources
- Arbeitnow, Remotive and Himalayas public feeds.
- Direct official board endpoints: Greenhouse, Lever, Ashby and SmartRecruiters. Add up to 12 company boards in the UI with provider and board slug. Board slugs are identifiers given by the employer/ATS; the app does not crawl career pages.
- USAJOBS is optional and requires a free API key and registered email. Set `USAJOBS_API_KEY` and `USAJOBS_EMAIL` in the server environment. See https://developer.usajobs.gov/ .

Several providers are remote-first, and no source is exhaustive. Filters only apply when feeds provide relevant metadata. For sources without a salary field, a minimum salary filter cannot exclude the listing. Unknown remote/on-site status is retained rather than falsely excluded.

## Features
- Resume search locally in-browser (PDF/DOCX/TXT) and manual multi-role search.
- Skill overlap score explains which detected resume skills appear in each listing. This is a simple text heuristic, not a hiring assessment.
- Salary, seniority, workplace, location and recency filters.
- Company board directory saved in local browser storage.
- Saved searches and application status tracker stored locally in the browser.
- Optional periodic refresh/browser notifications while the page is open. Browser notification permission is requested only when the user opts in; no background service is installed.
- LinkedIn button opens LinkedIn’s official job-search page. The app does not scrape or automate LinkedIn; its general job listings are not exposed through a public search API.

No resume is uploaded. Do not put credentials in the repository. Job portal listings and contact details should be verified before applying.
