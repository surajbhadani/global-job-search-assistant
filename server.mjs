import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT) || 3000;
const root = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_RESULTS = 100;
const MAX_ROLES = 10;

app.use(express.static(path.join(root, 'public')));

function clean(value, maxLength = 100) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchableText(job) {
  return normalizeText([job.title, job.company, job.location, job.description, ...(job.tags ?? [])].join(' '));
}

function normalizeArbeitnow(job) {
  return {
    id: `arbeitnow:${job.slug || job.url}`,
    title: job.title || 'Untitled role',
    company: job.company_name || 'Company not listed',
    location: job.location || 'Location not specified',
    url: job.url,
    source: 'Arbeitnow',
    postedAt: job.created_at ? new Date(Number(job.created_at) * 1000).toISOString() : null,
    remote: Boolean(job.remote),
    tags: Array.isArray(job.tags) ? job.tags : [],
    description: String(job.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  };
}

function normalizeRemotive(job) {
  return {
    id: `remotive:${job.id}`,
    title: job.title || 'Untitled role',
    company: job.company_name || 'Company not listed',
    location: job.candidate_required_location || 'Remote / location not specified',
    url: job.url,
    source: 'Remotive',
    postedAt: job.publication_date || null,
    remote: true,
    tags: Array.isArray(job.tags) ? job.tags : [],
    description: String(job.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  };
}

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
  return response.json();
}

async function loadFeeds(roles) {
  const cacheKey = roles.map(normalizeText).sort().join('|');
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const results = await Promise.allSettled([
    getJson('https://www.arbeitnow.com/api/job-board-api').then(data => ({
      source: 'Arbeitnow', jobs: (data.data || []).map(normalizeArbeitnow)
    })),
    ...roles.map(role => getJson(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(role)}&limit=100`).then(data => ({
      source: 'Remotive', jobs: (data.jobs || []).map(normalizeRemotive)
    })))
  ]);

  const feeds = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  const errors = results.flatMap((result, index) => result.status === 'rejected'
    ? [`${index === 0 ? 'Arbeitnow' : `Remotive (${roles[index - 1]})`}: ${result.reason?.message || 'Unavailable'}`]
    : []);
  const value = { feeds, errors };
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

  const regionalAliases = {
    india: ['bengaluru', 'bangalore', 'mumbai', 'hyderabad', 'pune', 'delhi', 'gurugram', 'gurgaon', 'chennai', 'noida', 'kolkata'],
    'united states': ['usa', 'us', 'new york', 'san francisco', 'seattle', 'austin', 'remote us'],
    'united kingdom': ['uk', 'london', 'manchester', 'edinburgh', 'remote uk']
  };
  const aliases = regionalAliases[query] || [];
  return aliases.some(alias => actual.includes(normalizeText(alias)));
}

app.get('/api/jobs', async (req, res) => {
  const rawRoles = req.query.roles ?? req.query.role ?? [];
  const roles = (Array.isArray(rawRoles) ? rawRoles : [rawRoles])
    .map(value => clean(value, 80)).filter(Boolean).slice(0, MAX_ROLES);
  const location = clean(req.query.location, 80);
  const keywords = clean(req.query.keywords, 160)
    .split(/[;,]+/).map(normalizeText).filter(Boolean);
  const days = Math.min(90, Math.max(1, Number.parseInt(req.query.days, 10) || 14));
  if (!roles.length) return res.status(400).json({ error: 'Add at least one job role.' });

  try {
    const { feeds, errors } = await loadFeeds(roles);
    const allJobs = feeds.flatMap(feed => feed.jobs)
      .filter((job, index, all) => all.findIndex(other => other.url === job.url) === index);
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const roleMatches = allJobs.filter(job => job.url && roles.some(role => matchesRole(job, role)));
    const locationMatches = roleMatches.filter(job => matchesLocation(job, location));
    const keywordMatches = locationMatches.filter(job => !keywords.length || keywords.some(keyword => searchableText(job).includes(keyword)));
    const recentMatches = keywordMatches.filter(job => {
      if (!job.postedAt) return true;
      const timestamp = Date.parse(job.postedAt);
      return Number.isNaN(timestamp) || timestamp >= cutoff;
    });
    const jobs = recentMatches
      .sort((a, b) => Date.parse(b.postedAt || 0) - Date.parse(a.postedAt || 0))
      .slice(0, MAX_RESULTS);

    res.json({
      jobs, errors, sources: [...new Set(feeds.map(feed => feed.source))], fetchedAt: new Date().toISOString(),
      counts: { fetched: allJobs.length, role: roleMatches.length, location: locationMatches.length, keywords: keywordMatches.length, recent: recentMatches.length }
    });
  } catch (error) {
    res.status(502).json({ error: 'Job feeds could not be reached. Please try again shortly.', detail: error.message });
  }
});

app.listen(port, () => console.log(`Job search assistant running at http://localhost:${port}`));
