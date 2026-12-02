import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT) || 3000;
const root = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RESULTS = 250;
const MAX_ROLES = 10;
const MAX_COMPANIES = 12;
app.use(express.static(path.join(root, 'public')));

const clean = (value, max = 120) => String(value ?? '').trim().slice(0, max);
const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();
const stripHtml = value => String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const safeDate = value => { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null; };
const searchable = job => norm([job.title, job.company, job.location, job.description, ...(job.tags || [])].join(' '));

async function getJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
function makeJob({ id, title, company, location, url, source, postedAt, remote = null, salaryMin = null, salaryMax = null, seniority = '', description = '', tags = [] }) {
  return { id: String(id || url), title: clean(title, 240) || 'Untitled role', company: clean(company, 160) || 'Company not listed', location: clean(location, 180) || 'Location not specified', url, source, postedAt: safeDate(postedAt), remote, salaryMin: Number.isFinite(Number(salaryMin)) ? Number(salaryMin) : null, salaryMax: Number.isFinite(Number(salaryMax)) ? Number(salaryMax) : null, seniority: clean(seniority, 80), description: stripHtml(description).slice(0, 5000), tags };
}
const normalizers = {
  Arbeitnow: j => makeJob({ id: `arbeitnow:${j.slug || j.url}`, title: j.title, company: j.company_name, location: j.location, url: j.url, source: 'Arbeitnow', postedAt: j.created_at ? Number(j.created_at) * 1000 : null, remote: Boolean(j.remote), description: j.description, tags: j.tags || [] }),
  Remotive: j => makeJob({ id: `remotive:${j.id}`, title: j.title, company: j.company_name, location: j.candidate_required_location || 'Remote', url: j.url, source: 'Remotive', postedAt: j.publication_date, remote: true, description: j.description, tags: j.tags || [] }),
  Himalayas: j => makeJob({ id: `himalayas:${j.id || j.slug || j.url}`, title: j.title || j.name, company: j.companyName || j.company_name || j.company?.name, location: j.location || j.locationRestrictions?.join(', ') || 'Remote', url: j.applicationLink || j.application_link || j.url || j.jobUrl, source: 'Himalayas', postedAt: j.pubDate || j.publishedAt || j.createdAt, remote: true, description: j.description || j.excerpt, tags: j.categories || j.tags || [] }),
  Greenhouse: (j, c) => makeJob({ id: `greenhouse:${c.slug}:${j.id}`, title: j.title, company: c.name || c.slug, location: j.location?.name, url: j.absolute_url, source: `Greenhouse · ${c.name || c.slug}`, postedAt: j.updated_at, description: j.content }),
  Lever: (j, c) => makeJob({ id: `lever:${c.slug}:${j.id}`, title: j.text, company: c.name || c.slug, location: j.categories?.location, url: j.hostedUrl || j.applyUrl, source: `Lever · ${c.name || c.slug}`, postedAt: j.createdAt, description: j.descriptionPlain || j.description, tags: [j.categories?.team, j.categories?.commitment].filter(Boolean) }),
  Ashby: (j, c) => makeJob({ id: `ashby:${c.slug}:${j.id || j.jobUrl}`, title: j.title, company: c.name || c.slug, location: j.location, url: j.jobUrl || j.applyUrl, source: `Ashby · ${c.name || c.slug}`, postedAt: j.publishedAt, remote: j.isRemote, description: j.descriptionPlain || j.description, tags: [j.department, j.team].filter(Boolean) }),
  SmartRecruiters: (j, c) => makeJob({ id: `smartrecruiters:${c.slug}:${j.id}`, title: j.name, company: j.company?.name || c.name || c.slug, location: [j.location?.city, j.location?.region, j.location?.country].filter(Boolean).join(', '), url: j.ref || `https://careers.smartrecruiters.com/${encodeURIComponent(c.slug)}/${encodeURIComponent(j.id)}`, source: `SmartRecruiters · ${c.name || c.slug}`, postedAt: j.releasedDate, remote: /remote/i.test(j.location?.remote || ''), description: j.jobAd?.sections?.['job description']?.text || '' })
};

function parseCompanies(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_COMPANIES).flatMap(entry => {
      const provider = clean(entry.provider, 30).toLowerCase();
      const slug = clean(entry.slug, 100);
      if (!['greenhouse', 'lever', 'ashby', 'smartrecruiters'].includes(provider) || !/^[a-zA-Z0-9._-]+$/.test(slug)) return [];
      return [{ provider, slug, name: clean(entry.name || slug, 100) }];
    });
  } catch { return []; }
}

async function companyJobs(company) {
  const { provider, slug } = company;
  if (provider === 'greenhouse') {
    const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`);
    return (data.jobs || []).map(j => normalizers.Greenhouse(j, company));
  }
  if (provider === 'lever') {
    const data = await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
    return (Array.isArray(data) ? data : []).map(j => normalizers.Lever(j, company));
  }
  if (provider === 'ashby') {
    const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`);
    return (data.jobs || []).map(j => normalizers.Ashby(j, company));
  }
  const data = await getJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=100`);
  return (data.content || []).map(j => normalizers.SmartRecruiters(j, company));
}

async function usaJobs(role, location) {
  if (!process.env.USAJOBS_API_KEY || !process.env.USAJOBS_EMAIL) return { jobs: [], error: null, enabled: false };
  const url = new URL('https://data.usajobs.gov/api/Search');
  url.searchParams.set('Keyword', role);
  url.searchParams.set('ResultsPerPage', '100');
  if (location) url.searchParams.set('LocationName', location);
  const data = await getJson(url.toString(), { headers: { Host: 'data.usajobs.gov', 'User-Agent': process.env.USAJOBS_EMAIL, 'Authorization-Key': process.env.USAJOBS_API_KEY } });
  const items = data.SearchResult?.SearchResultItems || [];
  const jobs = items.map(({ MatchedObjectDescriptor: j }) => {
    const pay = j.PositionRemuneration?.[0] || {};
    const schedule = (j.PositionSchedule || []).map(x => x.Name).join(', ');
    const telework = j.UserArea?.Details?.TeleworkEligible;
    return makeJob({ id: `usajobs:${j.PositionID}`, title: j.PositionTitle, company: j.OrganizationName, location: j.PositionLocationDisplay, url: j.PositionURI, source: 'USAJOBS', postedAt: j.PublicationStartDate, remote: telework === 'Yes' ? true : null, salaryMin: pay.MinimumRange, salaryMax: pay.MaximumRange, seniority: schedule, description: j.UserArea?.Details?.JobSummary, tags: [schedule, telework === 'Yes' ? 'Telework eligible' : ''].filter(Boolean) });
  });
  return { jobs, enabled: true };
}

async function fetchAll(roles, location, companies, useUsaJobs) {
  const key = JSON.stringify([roles.map(norm).sort(), norm(location), companies, useUsaJobs]);
  const old = cache.get(key);
  if (old && Date.now() - old.at < CACHE_TTL_MS) return old.value;
  const tasks = [
    { name: 'Arbeitnow', run: () => getJson('https://www.arbeitnow.com/api/job-board-api').then(d => (d.data || []).map(normalizers.Arbeitnow)) },
    ...roles.flatMap(role => [
      { name: `Remotive (${role})`, run: () => getJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(role)}&limit=100`).then(d => (d.jobs || []).map(normalizers.Remotive)) },
      { name: `Himalayas (${role})`, run: () => getJson(`https://himalayas.app/jobs/api/search?keyword=${encodeURIComponent(role)}&limit=20`).then(d => (d.jobs || d.results || []).map(normalizers.Himalayas)) }
    ]),
    ...companies.map(company => ({ name: `${company.provider} (${company.name})`, run: () => companyJobs(company) }))
  ];
  if (useUsaJobs) tasks.push({ name: 'USAJOBS', run: async () => (await usaJobs(roles[0], location)).jobs });
  const settled = await Promise.allSettled(tasks.map(task => task.run()));
  const jobs = settled.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const errors = settled.flatMap((result, i) => result.status === 'rejected' ? [`${tasks[i].name}: ${result.reason?.message || 'Unavailable'}`] : []);
  const sources = [...new Set(settled.flatMap((result, i) => result.status === 'fulfilled' && result.value.length ? [tasks[i].name.split(' (')[0]] : []))];
  const value = { jobs, errors, sources, usaJobsConfigured: Boolean(process.env.USAJOBS_API_KEY && process.env.USAJOBS_EMAIL) };
  cache.set(key, { at: Date.now(), value });
  return value;
}

const ROLE_ALIASES = { sre: ['site reliability engineer', 'site reliability engineering'], devops: ['dev ops', 'development operations'], 'software engineer': ['software developer', 'software engineering'], 'frontend engineer': ['front end engineer', 'frontend developer'], 'backend engineer': ['back end engineer', 'backend developer'], 'data scientist': ['data science'], 'machine learning engineer': ['ml engineer', 'machine learning'] };
function matchRole(job, role) {
  const q = norm(role); const title = norm(job.title);
  if (title.includes(q)) return true;
  const aliases = ROLE_ALIASES[q] || [];
  return aliases.some(alias => title.includes(norm(alias))) || q.split(' ').filter(x => x.length > 1).every(word => title.includes(word));
}
function remoteType(job) { return job.remote === true ? 'remote' : job.remote === false ? 'onsite' : 'unknown'; }

app.get('/api/jobs', async (req, res) => {
  const rawRoles = req.query.roles ?? req.query.role ?? [];
  const roles = (Array.isArray(rawRoles) ? rawRoles : [rawRoles]).map(x => clean(x, 80)).filter(Boolean).slice(0, MAX_ROLES);
  if (!roles.length) return res.status(400).json({ error: 'Add at least one role or skill to search.' });
  const location = clean(req.query.location, 100);
  const keywords = clean(req.query.keywords, 300).split(/[;,]+/).map(norm).filter(Boolean);
  const days = Math.min(90, Math.max(1, Number.parseInt(req.query.days, 10) || 14));
  const minimumSalary = Number(req.query.minimumSalary) || 0;
  const workplace = clean(req.query.workplace, 20).toLowerCase();
  const seniority = norm(req.query.seniority);
  const companies = parseCompanies(req.query.companies);
  const useUsaJobs = req.query.usaJobs === 'true';
  try {
    const data = await fetchAll(roles, location, companies, useUsaJobs);
    const all = data.jobs.filter(j => j.url && /^https?:\/\//i.test(j.url)).filter((j, i, a) => a.findIndex(other => other.url === j.url) === i);
    const cutoff = Date.now() - days * 86400000;
    const roleMatches = all.filter(job => roles.some(role => matchRole(job, role)) || (job.title && roles.every(role => norm(role).length < 3) && roles.some(role => searchable(job).includes(norm(role)))));
    const loc = norm(location);
    const locationMatches = roleMatches.filter(job => !loc || ['worldwide', 'global', 'anywhere'].includes(loc) || norm(job.location).includes(loc));
    const keywordMatches = locationMatches.filter(job => !keywords.length || keywords.some(keyword => searchable(job).includes(keyword)));
    const recent = keywordMatches.filter(job => !job.postedAt || Date.parse(job.postedAt) >= cutoff);
    const salaryMatches = recent.filter(job => !minimumSalary || job.salaryMax == null || job.salaryMax >= minimumSalary);
    const workplaceMatches = salaryMatches.filter(job => !['remote', 'onsite'].includes(workplace) || remoteType(job) === workplace || remoteType(job) === 'unknown');
    const seniorityMatches = workplaceMatches.filter(job => !seniority || norm(job.seniority + ' ' + job.title + ' ' + job.description).includes(seniority));
    const jobs = seniorityMatches.sort((a, b) => Date.parse(b.postedAt || 0) - Date.parse(a.postedAt || 0)).slice(0, MAX_RESULTS);
    res.json({ jobs, errors: data.errors, sources: data.sources, usaJobsConfigured: data.usaJobsConfigured, fetchedAt: new Date().toISOString(), counts: { fetched: all.length, role: roleMatches.length, location: locationMatches.length, keywords: keywordMatches.length, recent: recent.length, filtered: seniorityMatches.length } });
  } catch (error) { res.status(502).json({ error: 'Job feeds could not be reached.', detail: error.message }); }
});

app.listen(port, () => console.log(`Job search assistant running at http://localhost:${port}`));
