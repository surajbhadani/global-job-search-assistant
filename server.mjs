import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT) || 3000;
const root = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RESULTS = 200;
const MAX_ROLES = 10;

app.use(express.static(path.join(root, 'public')));

function clean(value, maxLength = 100) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchableText(job) {
  return normalizeText([job.title, job.company, job.location, job.description, ...(job.tags ?? [])].join(' '));
}

function safeDate(value, seconds = false) {
  if (!value) return null;
  const date = new Date(seconds ? Number(value) * 1000 : value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function stripHtml(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeArbeitnow(job) {
  return {
    id: `arbeitnow:${job.slug || job.url}`, title: job.title || 'Untitled role',
    company: job.company_name || 'Company not listed', location: job.location || 'Location not specified',
    url: job.url, source: 'Arbeitnow', postedAt: safeDate(job.created_at, true), remote: Boolean(job.remote),
    tags: Array.isArray(job.tags) ? job.tags : [], description: stripHtml(job.description)
  };
}

function normalizeRemotive(job) {
  return {
    id: `remotive:${job.id}`, title: job.title || 'Untitled role',
    company: job.company_name || 'Company not listed',
    location: job.candidate_required_location || 'Remote / location not specified',
    url: job.url, source: 'Remotive', postedAt: safeDate(job.publication_date), remote: true,
    tags: Array.isArray(job.tags) ? job.tags : [], description: stripHtml(job.description)
  };
}

function normalizeHimalayas(job) {
  const tags = job.categories ?? job.tags ?? [];
  return {
    id: `himalayas:${job.id || job.slug || job.applicationLink || job.url}`,
    title: job.title || job.name || 'Untitled role',
    company: job.companyName || job.company_name || job.company?.name || 'Company not listed',
    location: job.location || job.locationRestrictions?.join(', ') || job.location_restrictions?.join(', ') || 'Remote / location not specified',
    url: job.applicationLink || job.application_link || job.url || job.jobUrl,
    source: 'Himalayas', postedAt: safeDate(job.pubDate || job.publishedAt || job.createdAt || job.created_at),
    remote: true, tags: Array.isArray(tags) ? tags : [],
    description: stripHtml(job.description || job.excerpt)
  };
}

function normalizeAdzuna(job) {
  const tags = [job.category?.label, job.contract_type, job.contract_time].filter(Boolean);
  return {
    id: `adzuna:${job.id}`, title: job.title || 'Untitled role',
    company: job.company?.display_name || 'Company not listed',
    location: job.location?.display_name || 'Location not specified',
    url: job.redirect_url || job.url, source: 'Adzuna', postedAt: safeDate(job.created), remote: false,
    tags, description: stripHtml(job.description)
  };
}

async function getJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
  return response.json();
}

const ADZUNA_COUNTRIES = {
  india: 'in', australia: 'au', canada: 'ca', germany: 'de', france: 'fr',
  ireland: 'ie', italy: 'it', mexico: 'mx', netherlands: 'nl', 'new zealand': 'nz',
  poland: 'pl', singapore: 'sg', 'south africa': 'za', spain: 'es',
  'united kingdom': 'gb', uk: 'gb', 'united states': 'us', usa: 'us', us: 'us',
  brazil: 'br', austria: 'at', belgium: 'be', switzerland: 'ch'
};

function adzunaCountry(location) {
  const configured = clean(process.env.ADZUNA_COUNTRY, 2).toLowerCase();
  if (/^[a-z]{2}$/.test(configured)) return configured;
  return ADZUNA_COUNTRIES[normalizeText(location)] || null;
}

async function loadFeeds(roles, location) {
  const cacheKey = `${roles.map(normalizeText).sort().join('|')}|${normalizeText(location)}|${adzunaCountry(location) || ''}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const requests = [
    { name: 'Arbeitnow', run: () => getJson('https://www.arbeitnow.com/api/job-board-api').then(data => ({ source: 'Arbeitnow', jobs: (data.data || []).map(normalizeArbeitnow) })) },
    ...roles.map(role => ({ name: `Remotive (${role})`, run: () => getJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(role)}&limit=100`).then(data => ({ source: 'Remotive', jobs: (data.jobs || []).map(normalizeRemotive) })) })),
    ...roles.map(role => ({ name: `Himalayas (${role})`, run: () => getJson(`https://himalayas.app/jobs/api/search?keyword=${encodeURIComponent(role)}&limit=20`).then(data => ({ source: 'Himalayas', jobs: (data.jobs || data.results || []).map(normalizeHimalayas) })) }))
  ];

  const country = adzunaCountry(location);
  if (process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY && country) {
    requests.push(...roles.map(role => ({
      name: `Adzuna (${role})`,
      run: () => {
        const url = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`);
        url.search = new URLSearchParams({
          app_id: process.env.ADZUNA_APP_ID,
          app_key: process.env.ADZUNA_APP_KEY,
          what: role,
          results_per_page: '50',
          sort_by: 'date'
        });
        if (location) url.searchParams.set('where', location);
        return getJson(url.toString()).then(data => ({ source: 'Adzuna', jobs: (data.results || []).map(normalizeAdzuna) }));
      }
    })));
  }

  const results = await Promise.allSettled(requests.map(request => request.run()));
  const feeds = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  const errors = results.flatMap((result, index) => result.status === 'rejected'
    ? [`${requests[index].name}: ${result.reason?.message || 'Unavailable'}`]
    : []);
  const value = { feeds, errors, adzunaConfigured: Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY && country) };
  cache.set(cacheKey, { at: Date.now(), value });
  return value;
}

const ROLE_ALIASES = {
  sre: ['site reliability engineer', 'site reliability engineering'],
  devops: ['dev ops', 'development operations'],
  'software engineer': ['software developer', 'software engineering'],
  'frontend engineer': ['front end engineer', 'frontend developer', 'front end developer'],
  'backend engineer': ['back end engineer', 'backend developer', 'back end developer'],
  'data scientist': ['data science'],
  'machine learning engineer': ['ml engineer', 'machine learning']
};

function matchesRole(job, role) {
  const query = normalizeText(role);
  const title = normalizeText(job.title);
  const body = searchableText(job);
  if (!query) return false;
  if (title.includes(query)) return true;
  const aliases = ROLE_ALIASES[query] || [];
  if (aliases.some(alias => title.includes(normalizeText(alias)))) return true;
  const words = query.split(' ').filter(word => word.length > 1);
  if (words.length && words.every(word => title.includes(word))) return true;
  return aliases.some(alias => body.includes(normalizeText(alias)));
}

function matchesLocation(job, location) {
  const query = normalizeText(location);
  if (!query || ['worldwide', 'anywhere', 'global'].includes(query)) return true;
  const actual = normalizeText(job.location);
  if (actual.includes(query)) return true;
  const aliases = {
    india: ['bengaluru', 'bangalore', 'mumbai', 'hyderabad', 'pune', 'delhi', 'gurugram', 'gurgaon', 'chennai', 'noida', 'kolkata'],
    'united states': ['usa', 'us', 'new york', 'san francisco', 'seattle', 'austin', 'remote us'],
    'united kingdom': ['uk', 'london', 'manchester', 'edinburgh', 'remote uk']
  }[query] || [];
  return aliases.some(alias => actual.includes(normalizeText(alias)));
}

app.get('/api/jobs', async (req, res) => {
  const rawRoles = req.query.roles ?? req.query.role ?? [];
  const roles = (Array.isArray(rawRoles) ? rawRoles : [rawRoles])
    .map(value => clean(value, 80)).filter(Boolean).slice(0, MAX_ROLES);
  const location = clean(req.query.location, 80);
  const keywords = clean(req.query.keywords, 160).split(/[;,]+/).map(normalizeText).filter(Boolean);
  const days = Math.min(90, Math.max(1, Number.parseInt(req.query.days, 10) || 14));
  if (!roles.length) return res.status(400).json({ error: 'Add at least one job role.' });

  try {
    const { feeds, errors, adzunaConfigured } = await loadFeeds(roles, location);
    const allJobs = feeds.flatMap(feed => feed.jobs)
      .filter(job => job.url && /^https?:\/\//i.test(job.url))
      .filter((job, index, all) => all.findIndex(other => other.url === job.url) === index);
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const roleMatches = allJobs.filter(job => roles.some(role => matchesRole(job, role)));
    const locationMatches = roleMatches.filter(job => matchesLocation(job, location));
    const keywordMatches = locationMatches.filter(job => !keywords.length || keywords.some(keyword => searchableText(job).includes(keyword)));
    const recentMatches = keywordMatches.filter(job => {
      if (!job.postedAt) return true;
      const timestamp = Date.parse(job.postedAt);
      return Number.isNaN(timestamp) || timestamp >= cutoff;
    });
    const jobs = recentMatches.sort((a, b) => Date.parse(b.postedAt || 0) - Date.parse(a.postedAt || 0)).slice(0, MAX_RESULTS);

    res.json({
      jobs, errors, adzunaConfigured,
      sources: [...new Set(feeds.map(feed => feed.source))], fetchedAt: new Date().toISOString(),
      counts: { fetched: allJobs.length, role: roleMatches.length, location: locationMatches.length, keywords: keywordMatches.length, recent: recentMatches.length }
    });
  } catch (error) {
    res.status(502).json({ error: 'Job feeds could not be reached. Please try again shortly.', detail: error.message });
  }
});

app.listen(port, () => console.log(`Job search assistant running at http://localhost:${port}`));
