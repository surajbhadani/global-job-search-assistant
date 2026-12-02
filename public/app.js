const form = document.querySelector('#search-form');
const button = document.querySelector('#submit-button');
const roleInput = document.querySelector('#role-input');
const addRoleButton = document.querySelector('#add-role');
const roleChips = document.querySelector('#role-chips');
const status = document.querySelector('#status');
const list = document.querySelector('#job-list');
const count = document.querySelector('#count');
const errors = document.querySelector('#feed-errors');
const bulkPanel = document.querySelector('#bulk-panel');
const selectionCount = document.querySelector('#selection-count');
const openNextButton = document.querySelector('#open-next');
const downloadChecklistButton = document.querySelector('#download-checklist');
const resumeFile = document.querySelector('#resume-file');
const resumeStatus = document.querySelector('#resume-status');
const resumeSearchFile = document.querySelector('#resume-search-file');
const resumeSearchStatus = document.querySelector('#resume-search-status');
const resumeMode = document.querySelector('#resume-mode');
const manualMode = document.querySelector('#manual-mode');
const detectedTerms = document.querySelector('#detected-terms');
const roles = [];
const selectedJobs = new Map();
const MAX_ROLES = 10;
const MAX_RESUME_BYTES = 10 * 1024 * 1024;
let applicationQueue = [];
let lastDetected = { roles: [], skills: [] };

const ROLE_SUGGESTIONS = [
  ['site reliability engineer', ['site reliability engineer', 'sre']], ['devops engineer', ['devops', 'dev ops']],
  ['platform engineer', ['platform engineering', 'internal developer platform']], ['cloud engineer', ['cloud engineer', 'aws', 'azure', 'gcp']],
  ['software engineer', ['software engineer', 'software developer', 'software development']], ['backend engineer', ['backend', 'back end', 'api development']],
  ['frontend engineer', ['frontend', 'front end', 'react', 'angular', 'vue']], ['data engineer', ['data engineer', 'data pipeline', 'spark', 'etl']],
  ['data scientist', ['data scientist', 'machine learning', 'data science']], ['security engineer', ['cybersecurity', 'information security', 'security engineer', 'soc analyst']],
  ['QA engineer', ['quality assurance', 'test automation', 'qa engineer', 'selenium']], ['product manager', ['product manager', 'product management']],
  ['project manager', ['project manager', 'project management', 'pmp']], ['business analyst', ['business analyst', 'business analysis']],
  ['UX designer', ['ux designer', 'user experience', 'product designer']], ['technical support engineer', ['technical support', 'customer support', 'troubleshooting']],
  ['systems administrator', ['system administrator', 'systems administrator', 'linux administrator']], ['network engineer', ['network engineer', 'networking', 'cisco']],
  ['database administrator', ['database administrator', 'dba', 'database management']], ['machine learning engineer', ['machine learning engineer', 'ml engineer', 'deep learning']],
  ['engineering manager', ['engineering manager', 'managed engineering team']], ['business development manager', ['business development', 'account executive', 'sales pipeline']],
  ['HR manager', ['human resources', 'talent acquisition', 'recruiting']], ['marketing manager', ['digital marketing', 'marketing manager', 'seo', 'campaign management']]
];
const SKILL_SUGGESTIONS = [
  'Kubernetes','Docker','AWS','Microsoft Azure','Google Cloud','Terraform','Ansible','Linux','Python','Java','JavaScript','TypeScript','Go','C++','C#','Ruby','PHP','SQL','PostgreSQL','MySQL','MongoDB','Redis','Kafka','Spark','Databricks','Snowflake','Airflow','dbt','ETL','Machine Learning','Deep Learning','TensorFlow','PyTorch','Pandas','React','Angular','Vue','Node.js','Django','Spring','REST API','GraphQL','Git','CI/CD','Jenkins','GitHub Actions','Prometheus','Grafana','Datadog','OpenTelemetry','incident management','SLO','observability','Cybersecurity','SIEM','SOC','penetration testing','Selenium','Cypress','Playwright','Jira','Agile','Scrum','Product management','Figma','UX research','Power BI','Tableau','Excel','Salesforce','SEO','Google Analytics','recruiting','payroll','PMP','communication','leadership'
];

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function normalizeText(value) { return String(value ?? '').toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim(); }

async function extractResumeText(file) {
  const name = file.name.toLowerCase();
  if (file.size > MAX_RESUME_BYTES) throw new Error('Please choose a resume smaller than 10 MB.');
  if (name.endsWith('.txt') || file.type === 'text/plain') return file.text();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    if (!window.pdfjsLib) throw new Error('PDF reader could not load. Check your internet connection and try again.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str).join(' '));
    }
    return pages.join('\n');
  }
  if (name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    if (!window.mammoth) throw new Error('DOCX reader could not load. Check your internet connection and try again.');
    return (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  throw new Error('Use a PDF, DOCX, or plain-text (.txt) resume. Legacy .doc files are not supported.');
}

function analyzeResume(text) {
  const normalized = normalizeText(text);
  return {
    roles: ROLE_SUGGESTIONS.filter(([, terms]) => terms.some(term => normalized.includes(normalizeText(term)))).map(([role]) => role).slice(0, MAX_ROLES),
    skills: SKILL_SUGGESTIONS.filter(skill => normalized.includes(normalizeText(skill))).slice(0, 10)
  };
}

function renderRoles() {
  roleChips.innerHTML = roles.map((role, index) => `<span class="role-chip">${escapeHtml(role)}<button type="button" class="remove-role" data-index="${index}" aria-label="Remove ${escapeHtml(role)}">×</button></span>`).join('');
  roleChips.querySelectorAll('.remove-role').forEach(item => item.addEventListener('click', () => {
    roles.splice(Number(item.dataset.index), 1); renderRoles(); roleInput.focus();
  }));
  addRoleButton.disabled = roles.length >= MAX_ROLES;
  roleInput.disabled = roles.length >= MAX_ROLES;
}
function addRole() {
  const value = roleInput.value.trim();
  if (!value) return;
  if (roles.length >= MAX_ROLES) { status.textContent = `You can add up to ${MAX_ROLES} job roles.`; return; }
  if (!roles.some(role => role.toLowerCase() === value.toLowerCase())) roles.push(value);
  roleInput.value = ''; renderRoles(); roleInput.focus();
}
addRoleButton.addEventListener('click', addRole);
roleInput.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addRole(); } });

document.querySelectorAll('input[name="search-mode"]').forEach(radio => radio.addEventListener('change', () => {
  const usingResume = document.querySelector('input[name="search-mode"]:checked').value === 'resume';
  resumeMode.hidden = !usingResume;
  manualMode.hidden = usingResume;
  button.textContent = usingResume ? 'Search jobs from resume' : 'Search jobs manually';
  status.textContent = usingResume ? 'Choose a resume to search by its detected skills and job titles.' : 'Enter one or more roles and search manually.';
}));

function formatDate(value) {
  if (!value) return 'Date not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not provided' : `Posted ${date.toLocaleDateString()}`;
}
function updateSelectionUi() {
  const selected = [...selectedJobs.values()];
  selectionCount.textContent = `${selected.length} job${selected.length === 1 ? '' : 's'} selected`;
  openNextButton.disabled = selected.length === 0;
  downloadChecklistButton.disabled = selected.length === 0;
  applicationQueue = selected.map(job => job.url);
}
function copyOutreachDraft(job) {
  const text = `Subject: Interest in ${job.title} at ${job.company}\n\nHello Hiring Team,\n\nI found the ${job.title} opening at ${job.company} and would like to express my interest. My experience appears relevant to the role, and I would welcome the opportunity to discuss how I could contribute.\n\nJob posting: ${job.url}\n\nI will attach my resume when contacting you through the employer’s official application or contact channel.\n\nBest regards,\n[Your name]`;
  navigator.clipboard.writeText(text).then(() => { status.textContent = 'Outreach email draft copied. Verify the employer’s official contact address and attach your resume yourself.'; }).catch(() => { window.prompt('Copy this draft, then contact the employer using an official address:', text); });
}
function renderJobs(jobs) {
  list.replaceChildren();
  if (!jobs.length) {
    list.innerHTML = '<div class="empty">No matching jobs found in the feeds for those filters. Try removing skills, broadening the location, or extending the date range.</div>';
    updateSelectionUi(); return;
  }
  list.innerHTML = jobs.map(job => `<article class="job-card">
    <div class="job-top"><label class="job-select"><input type="checkbox" class="job-checkbox" data-job-id="${escapeHtml(job.id)}" ${selectedJobs.has(job.id) ? 'checked' : ''}> Select for application queue</label><span class="source">${escapeHtml(job.source)}</span><span class="posted">${escapeHtml(formatDate(job.postedAt))}</span></div>
    <h3>${escapeHtml(job.title)}</h3><p class="company">${escapeHtml(job.company)}</p><p class="location">${escapeHtml(job.location)}${job.remote ? ' · Remote' : ''}</p>
    <p class="description">${escapeHtml(job.description || 'No description provided by the feed.').slice(0, 360)}${job.description?.length > 360 ? '…' : ''}</p>
    <div class="job-bottom"><div class="tags">${(job.tags || []).slice(0, 4).map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</div><div class="job-links"><button class="draft-email secondary-button" type="button" data-job-id="${escapeHtml(job.id)}">Copy email draft</button><a class="apply-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer">View and apply ↗</a></div></div>
  </article>`).join('');
  bulkPanel.hidden = false;
  list.querySelectorAll('.job-checkbox').forEach(checkbox => checkbox.addEventListener('change', () => {
    const job = jobs.find(item => item.id === checkbox.dataset.jobId);
    if (checkbox.checked && job) selectedJobs.set(job.id, job); else selectedJobs.delete(checkbox.dataset.jobId);
    updateSelectionUi();
  }));
  list.querySelectorAll('.draft-email').forEach(draft => draft.addEventListener('click', () => {
    const job = jobs.find(item => item.id === draft.dataset.jobId); if (job) copyOutreachDraft(job);
  }));
  updateSelectionUi();
}
function explainNoResults(counts, sources) {
  if (!sources.length) return 'No job feeds responded. Check your internet connection and try again.';
  if (!counts.fetched) return 'The job feeds responded but returned no listings. Try again later.';
  if (!counts.role) return `Loaded ${counts.fetched} listings, but none matched the selected roles. Try broader job titles or abbreviations.`;
  if (!counts.location) return `Found ${counts.role} role matches, but none listed the requested location. Try a city, “Worldwide”, or leave location blank.`;
  if (!counts.keywords) return `Found ${counts.location} location matches, but none included those skills. Remove or simplify the keywords.`;
  if (!counts.recent) return `Found ${counts.keywords} matches, but none were posted within the selected time range. Try a longer range.`;
  return 'No listings matched all selected filters.';
}
async function searchJobs(searchRoles, keywordText) {
  const params = new URLSearchParams({ location: document.querySelector('#location').value, days: document.querySelector('#days').value, keywords: keywordText });
  searchRoles.forEach(role => params.append('roles', role));
  button.disabled = true; button.textContent = 'Searching…';
  status.textContent = `Searching jobs for ${searchRoles.join(', ')}…`;
  list.replaceChildren(); count.hidden = true; errors.hidden = true; detectedTerms.hidden = true;
  try {
    const response = await fetch(`/api/jobs?${params}`); const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Search failed.');
    renderJobs(data.jobs); count.textContent = `${data.jobs.length} jobs`; count.hidden = false;
    status.textContent = data.jobs.length ? `Updated ${new Date(data.fetchedAt).toLocaleTimeString()}. Showing jobs posted within ${params.get('days')} days.` : explainNoResults(data.counts, data.sources);
    if (data.errors.length) { errors.textContent = `Some feeds were unavailable: ${data.errors.join(' · ')}`; errors.hidden = false; }
    if (lastDetected.roles.length || lastDetected.skills.length) {
      detectedTerms.textContent = `Resume search terms — roles: ${lastDetected.roles.join(', ') || 'none detected'}; skills: ${lastDetected.skills.join(', ') || 'none detected'}. The search matches role titles and any listed skill. Edit these in manual search if needed.`;
      detectedTerms.hidden = false;
    }
  } catch (error) { status.textContent = error.message; list.innerHTML = '<div class="empty">Could not load jobs. Please try again.</div>'; }
  finally { button.disabled = false; button.textContent = document.querySelector('input[name="search-mode"]:checked').value === 'resume' ? 'Search jobs from resume' : 'Search jobs manually'; }
}

openNextButton.addEventListener('click', () => {
  const nextUrl = applicationQueue.shift(); if (!nextUrl) return;
  window.open(nextUrl, '_blank', 'noopener,noreferrer');
  openNextButton.textContent = applicationQueue.length ? `Open next (${applicationQueue.length} left)` : 'All selected pages opened';
  openNextButton.disabled = applicationQueue.length === 0;
});
downloadChecklistButton.addEventListener('click', () => {
  const rows = [['Role','Company','Location','Posted','Source','Application URL','Resume filename','Status']];
  for (const job of selectedJobs.values()) rows.push([job.title,job.company,job.location,job.postedAt || '',job.source,job.url,resumeFile.files[0]?.name || '','Review and submit manually']);
  const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = 'job-application-checklist.csv'; link.click(); URL.revokeObjectURL(link.href);
});
resumeFile.addEventListener('change', () => {
  const file = resumeFile.files[0];
  resumeStatus.textContent = file ? `Selected locally: ${file.name}. It has not been uploaded; attach it on each employer’s page.` : 'A resume file is not uploaded or attached automatically. Attach it on each employer’s application page.';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const mode = document.querySelector('input[name="search-mode"]:checked').value;
  if (mode === 'resume') {
    const file = resumeSearchFile.files[0];
    if (!file) { status.textContent = 'Choose a resume file first.'; resumeSearchFile.focus(); return; }
    button.disabled = true; button.textContent = 'Reading resume…';
    resumeSearchStatus.textContent = 'Extracting resume text locally, then searching job feeds…';
    try {
      const text = await extractResumeText(file);
      if (!text.trim()) throw new Error('No readable text found. Scanned PDFs need OCR before searching.');
      lastDetected = analyzeResume(text);
      if (!lastDetected.roles.length && !lastDetected.skills.length) throw new Error('Could not detect job titles or supported skills. Try manual search or a text-based resume.');
      const searchRoles = lastDetected.roles.length ? lastDetected.roles : lastDetected.skills.slice(0, 5);
      resumeSearchStatus.textContent = `Detected ${lastDetected.roles.length} roles and ${lastDetected.skills.length} skills. Searching now…`;
      await searchJobs(searchRoles, lastDetected.skills.join(', '));
      resumeSearchStatus.textContent = `Resume-based search complete. Detected roles: ${lastDetected.roles.join(', ') || 'none'}; skills: ${lastDetected.skills.join(', ') || 'none'}.`;
    } catch (error) { status.textContent = error.message; resumeSearchStatus.textContent = error.message; button.disabled = false; button.textContent = 'Search jobs from resume'; }
    return;
  }
  if (roleInput.value.trim()) addRole();
  if (!roles.length) { status.textContent = 'Add at least one job role.'; roleInput.focus(); return; }
  lastDetected = { roles: [], skills: [] };
  await searchJobs(roles, document.querySelector('#keywords').value);
});
