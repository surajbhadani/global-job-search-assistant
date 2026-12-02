const form = document.querySelector('#search-form');
const button = document.querySelector('#submit-button');
const status = document.querySelector('#status');
const list = document.querySelector('#job-list');
const count = document.querySelector('#count');
const errors = document.querySelector('#feed-errors');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function formatDate(value) {
  if (!value) return 'Date not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not provided' : `Posted ${date.toLocaleDateString()}`;
}

function renderJobs(jobs) {
  list.replaceChildren();
  if (!jobs.length) {
    list.innerHTML = '<div class="empty">No matching jobs found in the feeds for those filters. Try removing skills, broadening the location, or extending the date range.</div>';
    return;
  }
  list.innerHTML = jobs.map(job => `
    <article class="job-card">
      <div class="job-top"><span class="source">${escapeHtml(job.source)}</span><span class="posted">${escapeHtml(formatDate(job.postedAt))}</span></div>
      <h3>${escapeHtml(job.title)}</h3>
      <p class="company">${escapeHtml(job.company)}</p>
      <p class="location">${escapeHtml(job.location)}${job.remote ? ' · Remote' : ''}</p>
      <p class="description">${escapeHtml(job.description || 'No description provided by the feed.').slice(0, 360)}${job.description?.length > 360 ? '…' : ''}</p>
      <div class="job-bottom"><div class="tags">${(job.tags || []).slice(0, 4).map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</div>
      <a class="apply-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer">View and apply ↗</a></div>
    </article>`).join('');
}

function explainNoResults(counts, sources) {
  if (!sources.length) return 'No job feeds responded. Check your internet connection and try again.';
  if (!counts.fetched) return 'The job feeds responded but returned no listings. Try again later.';
  if (!counts.role) return `Loaded ${counts.fetched} listings, but none matched that role. Try a broader title or abbreviation (for example, SRE).`;
  if (!counts.location) return `Found ${counts.role} role matches, but none listed the requested location. Try a city, “Worldwide”, or leave location blank.`;
  if (!counts.keywords) return `Found ${counts.location} location matches, but none included those skills. Remove or simplify the keywords.`;
  if (!counts.recent) return `Found ${counts.keywords} matches, but none were posted within the selected time range. Try a longer range.`;
  return 'No listings matched all selected filters.';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const params = new URLSearchParams(new FormData(form));
  button.disabled = true;
  button.textContent = 'Searching…';
  status.textContent = 'Searching public job feeds…';
  list.replaceChildren();
  count.hidden = true;
  errors.hidden = true;
  try {
    const response = await fetch(`/api/jobs?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Search failed.');
    renderJobs(data.jobs);
    count.textContent = `${data.jobs.length} jobs`;
    count.hidden = false;
    status.textContent = data.jobs.length
      ? `Updated ${new Date(data.fetchedAt).toLocaleTimeString()}. Showing jobs posted within ${params.get('days')} days.`
      : explainNoResults(data.counts, data.sources);
    if (data.errors.length) {
      errors.textContent = `Some feeds were unavailable: ${data.errors.join(' · ')}`;
      errors.hidden = false;
    }
  } catch (error) {
    status.textContent = error.message;
    list.innerHTML = '<div class="empty">Could not load jobs. Please try again.</div>';
  } finally {
    button.disabled = false;
    button.textContent = 'Search jobs';
  }
});
