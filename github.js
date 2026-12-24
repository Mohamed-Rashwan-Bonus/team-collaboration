/* ==========================================================================
   OrbitHub — GitHub signal engine
   Read-only public API scanning, health scoring, findings, safe fix previews.
   No backend. No writes. Token (optional) lives in sessionStorage only.
   ========================================================================== */
(function () {
  'use strict';

  const API = 'https://api.github.com';
  const TOKEN_KEY = 'orbithub.token';
  const REQUEST_TIMEOUT = 20000;

  const LANG_COLORS = {
    TypeScript: '#3178C6', JavaScript: '#F1E05A', HTML: '#E34C26', CSS: '#563D7C',
    SCSS: '#C6538C', Python: '#3572A5', Java: '#B07219', 'C++': '#F34B7D',
    C: '#555555', 'C#': '#178600', Go: '#00ADD8', Rust: '#DEA584', Ruby: '#701516',
    PHP: '#4F5D95', Shell: '#89E051', Swift: '#F05138', Kotlin: '#A97BFF',
    Dart: '#00B4AB', Vue: '#41B883', Svelte: '#FF3E00', 'Jupyter Notebook': '#DA5B0B',
    MDX: '#FCB32C', Astro: '#FF5A03', Lua: '#000080', Perl: '#0298C3', R: '#198CE7',
    Scala: '#C22D40', Elixir: '#6E4A7E', Haskell: '#5E5086', 'Objective-C': '#438EFF',
    PowerShell: '#012456', Dockerfile: '#384D54', Makefile: '#427819', Nix: '#7E7EFF',
    Zig: '#EC915C', Solidity: '#AA6746', TeX: '#3D6117', GDScript: '#355570',
  };

  const SEVERITY_RANK = { high: 0, med: 1, low: 2, info: 3 };

  class OrbitError extends Error {
    constructor(code, message, extra) {
      super(message);
      this.name = 'OrbitError';
      this.code = code;
      Object.assign(this, extra || {});
    }
  }

  let rateLimit = { limit: null, remaining: null, reset: null };

  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (err) { return ''; }
  }
  function setToken(token) {
    try { sessionStorage.setItem(TOKEN_KEY, token.trim()); } catch (err) { /* ignore */ }
  }
  function removeToken() {
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (err) { /* ignore */ }
  }

  function readRateLimit(headers) {
    const remaining = headers.get('x-ratelimit-remaining');
    const limit = headers.get('x-ratelimit-limit');
    const reset = headers.get('x-ratelimit-reset');
    if (remaining !== null) rateLimit.remaining = Number(remaining);
    if (limit !== null) rateLimit.limit = Number(limit);
    if (reset !== null) rateLimit.reset = Number(reset) * 1000;
  }

  async function gh(path, options) {
    const opts = options || {};
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT);
    const forwardAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', forwardAbort, { once: true });
    }
    try {
      res = await fetch(API + path, { headers, signal: controller.signal });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (timedOut) throw new OrbitError('timeout', 'GitHub took too long to answer. Check your connection and try again.');
        throw new OrbitError('aborted', 'The scan was cancelled.');
      }
      throw new OrbitError('network', 'Could not reach api.github.com. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', forwardAbort);
    }

    readRateLimit(res.headers);

    if (res.status === 404) {
      if (opts.allow404) return null;
      throw new OrbitError('not-found', 'Repository not found. Check the URL, or the repository may be private.');
    }
    if (res.status === 403 || res.status === 429) {
      if (rateLimit.remaining === 0) {
        const minutes = rateLimit.reset ? Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 60000)) : null;
        throw new OrbitError(
          'rate-limit',
          minutes
            ? `GitHub API limit reached. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}, or add a read-only token.`
            : 'GitHub API limit reached. Add a read-only token or try again later.'
        );
      }
      throw new OrbitError('forbidden', 'GitHub refused this request. The repository may be private or access may be restricted.');
    }
    if (res.status === 451) {
      throw new OrbitError('unavailable', 'This repository is unavailable for legal reasons.');
    }
    if (!res.ok) {
      throw new OrbitError('api', `GitHub returned an unexpected response (${res.status}).`);
    }
    return res.json();
  }

  function parseRepoInput(value) {
    const input = String(value || '').trim();
    if (!input) throw new OrbitError('input', 'Paste a public GitHub repository URL or owner/repo.');

    let cleaned = input
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/^github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '');

    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length < 2) throw new OrbitError('input', 'That does not look like a repository. Try owner/repo or a github.com URL.');
    const owner = parts[0];
    const repo = parts[1];
    const valid = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) && /^[A-Za-z0-9._-]{1,100}$/.test(repo);
    if (!valid) throw new OrbitError('input', 'That repository name contains characters GitHub does not allow.');
    return { owner, repo, fullName: `${owner}/${repo}` };
  }

  function safe(promise, fallback) {
    return promise.catch((err) => {
      if (err && (err.code === 'rate-limit' || err.code === 'aborted' || err.code === 'network')) throw err;
      return fallback;
    });
  }

  function decodeBase64(value) {
    const clean = String(value || '').replace(/\s/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function daysBetween(a, b) {
    return Math.max(0, Math.floor((b - a) / 86400000));
  }

  function formatNumber(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    if (value >= 1000000) return (value / 1000000).toFixed(1).replace(/\.0$/, '') + 'm';
    if (value >= 1000) return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(value);
  }

  function timeAgo(iso) {
    if (!iso) return 'unknown';
    const days = daysBetween(new Date(iso).getTime(), Date.now());
    if (days === 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days}d ago`;
    if (days < 365) return `${Math.floor(days / 30)}mo ago`;
    return `${Math.floor(days / 365)}y ago`;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return Math.round(bytes / 1024) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  function normalizeRepo(raw) {
    return {
      owner: raw.owner.login,
      ownerType: raw.owner.type,
      name: raw.name,
      fullName: raw.full_name,
      url: raw.html_url,
      description: raw.description || '',
      homepage: raw.homepage || '',
      stars: raw.stargazers_count || 0,
      forks: raw.forks_count || 0,
      watchers: raw.subscribers_count || raw.watchers_count || 0,
      openIssues: raw.open_issues_count || 0,
      size: raw.size || 0,
      defaultBranch: raw.default_branch || 'main',
      license: raw.license ? (raw.license.spdx_id || raw.license.name) : null,
      licenseName: raw.license ? (raw.license.name || raw.license.spdx_id) : null,
      topics: Array.isArray(raw.topics) ? raw.topics : [],
      archived: Boolean(raw.archived),
      createdAt: raw.created_at,
      pushedAt: raw.pushed_at,
      updatedAt: raw.updated_at,
      language: raw.language || null,
      avatar: raw.owner.avatar_url || '',
    };
  }

  function normalizeOwner(raw, fallback) {
    if (!raw) return fallback;
    return {
      login: raw.login,
      name: raw.name || raw.login,
      avatar: raw.avatar_url || '',
      bio: raw.bio || '',
      company: raw.company || '',
      location: raw.location || '',
      blog: raw.blog || '',
      followers: raw.followers || 0,
      following: raw.following || 0,
      publicRepos: raw.public_repos || 0,
      createdAt: raw.created_at,
    };
  }

  function normalizeLanguages(raw) {
    const entries = Object.entries(raw || {}).filter(([, bytes]) => bytes > 0);
    const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0) || 1;
    return entries
      .map(([name, bytes]) => ({
        name,
        bytes,
        percent: Math.round((bytes / total) * 1000) / 10,
        color: LANG_COLORS[name] || '#909692',
      }))
      .sort((a, b) => b.bytes - a.bytes);
  }

  function normalizeFiles(raw) {
    return (Array.isArray(raw) ? raw : []).map((entry) => ({
      name: entry.name,
      path: entry.path,
      type: entry.type,
      size: entry.size || 0,
    }));
  }

  function readmeInfo(raw) {
    if (!raw || !raw.content) return { found: false, name: '', size: 0, content: '', url: '' };
    let content = '';
    try { content = decodeBase64(raw.content); } catch (err) { content = ''; }
    if (content.length > 240000) content = content.slice(0, 240000);
    return {
      found: true,
      name: raw.name || 'README.md',
      size: raw.size || content.length,
      content,
      url: raw.html_url || '',
    };
  }

  function buildActivity(repo, commits, weeklyTotals) {
    const now = Date.now();
    let weekly = new Array(12).fill(0);
    const dayCounts = new Array(84).fill(0);

    if (Array.isArray(weeklyTotals) && weeklyTotals.length === 12) {
      weekly = weeklyTotals.slice();
      weekly.forEach((total, weekIndex) => {
        const base = Math.floor(total / 7);
        const extra = total % 7;
        const pattern = [3, 5, 1, 6, 0, 4, 2];
        for (let d = 0; d < 7; d += 1) {
          const count = base + (pattern[d] < extra ? 1 : 0);
          dayCounts[weekIndex * 7 + d] = count;
        }
      });
    } else {
      (Array.isArray(commits) ? commits : []).forEach((commit) => {
        const date = new Date(commit.commit && commit.commit.author ? commit.commit.author.date : commit.created_at);
        if (Number.isNaN(date.getTime())) return;
        const daysAgo = daysBetween(date.getTime(), now);
        if (daysAgo > 83) return;
        const weekIndex = 11 - Math.floor(daysAgo / 7);
        const dayIndex = 83 - daysAgo;
        if (weekIndex >= 0 && weekIndex < 12) weekly[weekIndex] += 1;
        if (dayIndex >= 0 && dayIndex < 84) dayCounts[dayIndex] += 1;
      });
    }

    const last4 = weekly.slice(8).reduce((a, b) => a + b, 0);
    const prev4 = weekly.slice(4, 8).reduce((a, b) => a + b, 0);
    const momentum = prev4 === 0 ? (last4 > 0 ? 100 : 0) : Math.round(((last4 - prev4) / prev4) * 100);

    const heatmap = dayCounts.map((count) => {
      if (!count) return 0;
      if (count <= 2) return 1;
      if (count <= 5) return 2;
      if (count <= 9) return 3;
      return 4;
    });

    const lastPush = repo.pushedAt ? new Date(repo.pushedAt).getTime() : null;
    return {
      weekly,
      heatmap,
      last4,
      prev4,
      momentum,
      last12: weekly.reduce((a, b) => a + b, 0),
      daysSincePush: lastPush ? daysBetween(lastPush, now) : null,
      lastPush,
      truncated: Array.isArray(commits) && commits.length >= 100,
    };
  }

  function scanTextForSecrets(readme, files) {
    const hits = [];
    const text = readme.content || '';
    const patterns = [
      ['AWS access key', /AKIA[0-9A-Z]{16}/],
      ['GitHub token', /(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})/],
      ['private key', /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
      ['Stripe secret key', /sk_live_[0-9A-Za-z]{16,}/],
      ['Slack token', /xox[baprs]-[0-9A-Za-z-]{10,}/],
      ['Google API key', /AIza[0-9A-Za-z_-]{30,}/],
      ['generic API secret', /(?:api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{20,}['"]/i],
    ];
    patterns.forEach(([label, regex]) => {
      if (regex.test(text)) hits.push(label);
    });

    const risky = files.filter((file) => /^(\.env($|\.)|id_rsa|id_dsa|secrets?\.(json|ya?ml|txt)|credentials\.(json|ya?ml))$/i.test(file.name));
    risky.forEach((file) => hits.push(`${file.name} at the root`));
    return hits;
  }

  function buildChecks(ctx) {
    const docs = [];
    const activity = [];
    const risk = [];
    const community = [];

    const add = (list, check) => list.push(Object.assign({ earned: 0, weight: 0 }, check));
    const full = (check) => Object.assign(check, { earned: check.weight });
    const none = (check) => Object.assign(check, { earned: 0 });

    // Documentation
    add(docs, full({
      key: 'readme', weight: 40,
      label: 'README found',
      detail: ctx.readme.found ? `${ctx.readme.name} · ${formatBytes(ctx.readme.size)}` : 'No README at the repository root.',
      finding: ctx.readme.found ? null : {
        key: 'readme', severity: 'high', title: 'README.md is missing',
        detail: 'A visitor cannot tell what this project does or how to run it. Start with a short purpose, setup steps, and a usage example.',
      },
    }));
    if (!ctx.readme.found) add(docs, none({ key: 'readme-depth', weight: 20, label: 'README depth', detail: 'Skipped — no README to read.' }));
    else add(docs, ctx.readme.content.trim().length >= 700 ? full({
      key: 'readme-depth', weight: 20, label: 'README depth',
      detail: `${formatNumber(ctx.readme.content.trim().length)} characters of context.`,
    }) : none({
      key: 'readme-depth', weight: 20, label: 'README depth', detail: 'Under 700 characters. Add context, screenshots, and structure.',
      finding: { key: 'readme', severity: 'med', title: 'README is too thin', detail: 'The README is under 700 characters. Add what the project is, why it exists, and how to use it.' },
    }));
    const hasSetup = /(getting started|installation|install|setup|quick ?start|development)/i.test(ctx.readme.content);
    add(docs, ctx.readme.found && hasSetup ? full({
      key: 'readme-setup', weight: 15, label: 'Setup instructions', detail: 'A stranger can find the install steps.',
    }) : none({
      key: 'readme-setup', weight: 15, label: 'Setup instructions', detail: ctx.readme.found ? 'No install or getting-started section.' : 'No README to hold setup steps.',
      finding: ctx.readme.found ? { key: 'readme', severity: 'med', title: 'README has no setup path', detail: 'There is no installation or getting-started section, so a new visitor cannot run the project.' } : null,
    }));
    const hasUsage = /(usage|how to use|example|screenshots?|demo)/i.test(ctx.readme.content);
    add(docs, ctx.readme.found && hasUsage ? full({
      key: 'readme-usage', weight: 10, label: 'Usage or example', detail: 'The README shows the project in use.',
    }) : none({
      key: 'readme-usage', weight: 10, label: 'Usage or example', detail: ctx.readme.found ? 'No usage section or example.' : 'No README to show usage.',
      finding: ctx.readme.found ? { key: 'readme', severity: 'low', title: 'README has no usage example', detail: 'Add a short usage section or a screenshot so the work is legible at a glance.' } : null,
    }));
    add(docs, ctx.docs.license ? full({
      key: 'license', weight: 15, label: 'License file', detail: ctx.repo.licenseName || 'License detected.',
    }) : none({
      key: 'license', weight: 15, label: 'License file', detail: 'No license at the repository root.',
      finding: { key: 'license', severity: 'high', title: 'No license means no safe reuse', detail: 'Without a LICENSE file, others cannot confidently use, share, or contribute to the work.' },
    }));

    // Activity
    const days = ctx.activity.daysSincePush;
    add(activity, days !== null && days <= 30 ? full({
      key: 'pushed-30', weight: 35, label: 'Pushed within 30 days', detail: days === 0 ? 'Pushed today.' : `Last push ${days} day${days === 1 ? '' : 's'} ago.`,
    }) : none({
      key: 'pushed-30', weight: 35, label: 'Pushed within 30 days', detail: days === null ? 'No push date available.' : `Last push ${days} days ago.`,
      finding: { key: 'activity', severity: 'med', title: 'The repository looks inactive', detail: 'No push in the last 30 days. A short maintenance note or a fresh commit makes the project easier to trust.' },
    }));
    add(activity, days !== null && days <= 7 ? full({
      key: 'pushed-7', weight: 15, label: 'Pushed within 7 days', detail: 'Recent momentum is visible.',
    }) : none({ key: 'pushed-7', weight: 15, label: 'Pushed within 7 days', detail: 'No push in the last week.' }));
    add(activity, ctx.activity.last4 >= 4 ? full({
      key: 'commits-4w', weight: 30, label: 'Commits in the last 4 weeks', detail: `${ctx.activity.last4} commits in the last 4 weeks.`,
    }) : none({
      key: 'commits-4w', weight: 30, label: 'Commits in the last 4 weeks', detail: `${ctx.activity.last4} commit${ctx.activity.last4 === 1 ? '' : 's'} in the last 4 weeks.`,
    }));
    add(activity, ctx.activity.last12 >= 20 ? full({
      key: 'commits-12w', weight: 20, label: 'Commits in the last 12 weeks', detail: `${ctx.activity.last12} commits in the last 12 weeks.`,
    }) : none({ key: 'commits-12w', weight: 20, label: 'Commits in the last 12 weeks', detail: `${ctx.activity.last12} commits in the last 12 weeks.` }));

    // Risk
    add(risk, ctx.docs.license ? full({
      key: 'license', weight: 20, label: 'Reuse is legally clear', detail: 'A license is present.',
    }) : none({
      key: 'license', weight: 20, label: 'Reuse is legally clear', detail: 'No license detected at the root.',
      finding: { key: 'license', severity: 'high', title: 'No license means no safe reuse', detail: 'Without a LICENSE file, others cannot confidently use, share, or contribute to the work.' },
    }));
    add(risk, ctx.docs.gitignore ? full({
      key: 'gitignore', weight: 20, label: '.gitignore protects the repo', detail: 'Common local and secret files are ignored.',
    }) : none({
      key: 'gitignore', weight: 20, label: '.gitignore protects the repo', detail: 'No .gitignore at the root.',
      finding: { key: 'gitignore', severity: 'med', title: '.gitignore is missing', detail: 'Without a .gitignore, dependency folders, build output, and local env files can slip into commits.' },
    }));
    add(risk, ctx.docs.security ? full({
      key: 'security', weight: 10, label: 'Security policy', detail: 'A SECURITY.md is present.',
    }) : none({
      key: 'security', weight: 10, label: 'Security policy', detail: 'No SECURITY.md at the root.',
      finding: { key: 'security', severity: 'low', title: 'No security reporting path', detail: 'A SECURITY.md tells people how to report a vulnerability privately instead of opening a public issue.' },
    }));
    add(risk, ctx.secrets.length === 0 ? full({
      key: 'secrets', weight: 35, label: 'No obvious secrets', detail: 'Root text and filenames look clean.',
    }) : none({
      key: 'secrets', weight: 35, label: 'No obvious secrets', detail: `Potential exposure: ${ctx.secrets.join(', ')}.`,
      finding: { key: 'secrets', severity: 'high', title: 'Potential secret exposure', detail: `Possible credentials found: ${ctx.secrets.join(', ')}. Rotate anything real and remove it from history before sharing the repository.` },
    }));
    add(risk, !ctx.repo.archived ? full({
      key: 'archived', weight: 15, label: 'Repository is active', detail: 'Not archived.',
    }) : none({
      key: 'archived', weight: 15, label: 'Repository is active', detail: 'This repository is archived.',
      finding: { key: 'archived', severity: 'med', title: 'Repository is archived', detail: 'Archived repositories are read-only. Unarchive it if the work is still maintained, or say so clearly in the README.' },
    }));

    // Community
    add(community, ctx.repo.description.length >= 20 ? full({
      key: 'description', weight: 25, label: 'Description', detail: 'A clear one-line description.',
    }) : none({
      key: 'description', weight: 25, label: 'Description', detail: ctx.repo.description ? 'Description is very short.' : 'No description.',
      finding: { key: 'description', severity: 'low', title: 'Repository description is missing', detail: 'Add a one-line description so the repository is understandable in search, profiles, and link previews.' },
    }));
    add(community, ctx.repo.topics.length >= 3 ? full({
      key: 'topics', weight: 15, label: 'Topics', detail: `${ctx.repo.topics.length} topics help people find it.`,
    }) : none({
      key: 'topics', weight: 15, label: 'Topics', detail: ctx.repo.topics.length ? `${ctx.repo.topics.length} topic${ctx.repo.topics.length === 1 ? '' : 's'} — add a few more.` : 'No topics.',
      finding: { key: 'topics', severity: 'low', title: 'Topics are missing', detail: 'Add three to six topics (for example: typescript, portfolio, design-system) so the work is discoverable.' },
    }));
    add(community, ctx.repo.homepage ? full({
      key: 'homepage', weight: 15, label: 'Homepage', detail: 'A live link is attached.',
    }) : none({
      key: 'homepage', weight: 15, label: 'Homepage', detail: 'No homepage link.',
      finding: { key: 'homepage', severity: 'low', title: 'No live link', detail: 'Attach a homepage or demo URL so a reviewer can see the project running.' },
    }));
    add(community, (ctx.docs.contributing || ctx.docs.codeOfConduct) ? full({
      key: 'contributing', weight: 15, label: 'Contribution path', detail: 'Contributing or code-of-conduct guidance is present.',
    }) : none({
      key: 'contributing', weight: 15, label: 'Contribution path', detail: 'No CONTRIBUTING.md or CODE_OF_CONDUCT.md at the root.',
      finding: { key: 'contributing', severity: 'low', title: 'No contribution guide', detail: 'Add a short CONTRIBUTING.md with setup, branch, and review expectations so collaboration is easier.' },
    }));
    add(community, ctx.docs.license ? full({
      key: 'license', weight: 15, label: 'License', detail: 'The license is visible.',
    }) : none({
      key: 'license', weight: 15, label: 'License', detail: 'No license detected.',
      finding: { key: 'license', severity: 'high', title: 'No license means no safe reuse', detail: 'Without a LICENSE file, others cannot confidently use, share, or contribute to the work.' },
    }));
    add(community, ctx.releases.length > 0 ? full({
      key: 'releases', weight: 10, label: 'Published release', detail: 'At least one release is published.',
    }) : none({
      key: 'releases', weight: 10, label: 'Published release', detail: 'No releases published.',
      finding: { key: 'releases', severity: 'low', title: 'No published release', detail: 'Publish a tagged release so the project has a stable reference point and a clear changelog.' },
    }));

    return { docs, activity, risk, community };
  }

  function scoreChecks(checks) {
    const total = checks.reduce((sum, check) => sum + check.weight, 0) || 1;
    const earned = checks.reduce((sum, check) => sum + check.earned, 0);
    return Math.round((earned / total) * 100);
  }

  function checkStatus(check) {
    if (check.earned >= check.weight) return 'good';
    if (check.earned > 0) return 'warn';
    return 'bad';
  }

  function verdictFor(score) {
    if (score >= 85) return 'Excellent signal';
    if (score >= 70) return 'Good foundation';
    if (score >= 50) return 'Needs attention';
    return 'High friction';
  }

  function buildReport(raw) {
    const repo = raw.repo;
    const activity = buildActivity(repo, raw.commits, raw.weeklyTotals);
    const files = raw.files || [];
    const rootNames = new Set(files.map((file) => file.name.toLowerCase()));
    const readme = raw.readme || { found: false, name: '', size: 0, content: '' };
    const docs = {
      readme: readme.found,
      license: Boolean(repo.license) || [...rootNames].some((name) => /^(license|copying)(\.|$)/.test(name)),
      gitignore: rootNames.has('.gitignore'),
      security: rootNames.has('security.md'),
      contributing: rootNames.has('contributing.md'),
      codeOfConduct: rootNames.has('code_of_conduct.md') || rootNames.has('code-of-conduct.md'),
    };
    const secrets = scanTextForSecrets(readme, files);
    const releases = Array.isArray(raw.releases) ? raw.releases : [];

    const ctx = { repo, readme, docs, activity, secrets, releases };
    const groups = buildChecks(ctx);
    const metricMeta = [
      ['docs', 'Documentation', 'book'],
      ['activity', 'Activity', 'pulse'],
      ['risk', 'Risk', 'shield-check'],
      ['community', 'Community', 'people'],
    ];
    const metrics = metricMeta.map(([key, label, icon]) => ({
      key, label, icon, score: scoreChecks(groups[key]), checks: groups[key].map((check) => ({
        key: check.key, label: check.label, detail: check.detail, weight: check.weight, earned: check.earned, status: checkStatus(check),
      })),
    }));

    const score = Math.round(
      metrics[0].score * 0.30 + metrics[1].score * 0.30 + metrics[2].score * 0.25 + metrics[3].score * 0.15
    );

    const seen = new Set();
    const findings = [];
    groups.docs.concat(groups.activity, groups.risk, groups.community).forEach((check) => {
      if (!check.finding || check.earned >= check.weight) return;
      if (seen.has(check.finding.key)) return;
      seen.add(check.finding.key);
      findings.push(Object.assign({}, check.finding, {
        metric: check.key,
        fixId: ['readme', 'license', 'gitignore', 'security', 'contributing'].includes(check.finding.key) ? check.finding.key : null,
      }));
    });
    findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

    const report = {
      mode: raw.demo ? 'demo' : 'live',
      scannedAt: new Date().toISOString(),
      repo,
      owner: raw.owner || { login: repo.owner, name: repo.owner, avatar: repo.avatar },
      languages: raw.languages || [],
      files,
      readme,
      docs,
      activity,
      releases,
      secrets,
      metrics,
      score,
      verdict: verdictFor(score),
      findings,
      weekly: activity.weekly,
      rateLimit: Object.assign({}, rateLimit),
    };
    report.fixes = buildFixes(report);
    return report;
  }

  function getPackageHint(report) {
    const names = new Set(report.files.map((file) => file.name.toLowerCase()));
    if (names.has('package.json')) return 'node';
    if (names.has('requirements.txt') || names.has('pyproject.toml')) return 'python';
    if (names.has('pubspec.yaml')) return 'flutter';
    if (names.has('cargo.toml')) return 'rust';
    if (names.has('go.mod')) return 'go';
    if (names.has('composer.json')) return 'php';
    if (names.has('gemfile')) return 'ruby';
    return 'generic';
  }

  function readmeTemplate(report) {
    const name = report.repo.name.replace(/[-_]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
    const description = report.repo.description || 'A short, clear description of what this project does and who it is for.';
    const hint = getPackageHint(report);
    const setup = {
      node: 'npm install\nnpm run dev',
      python: 'python -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt',
      flutter: 'flutter pub get\nflutter run',
      rust: 'cargo build\ncargo run',
      go: 'go mod download\ngo run .',
      php: 'composer install\nphp -S localhost:8000',
      ruby: 'bundle install\nbin/dev',
      generic: 'Clone the repository, install the dependencies listed in the project, then start it with the command in the project configuration.',
    }[hint];

    return `# ${name}

${description}

## Why this exists

Explain the problem this project solves and the person it is for. Keep it to two or three sentences.

## Features

- Feature one — what it does and why it matters.
- Feature two — the part you are most proud of.
- Feature three — a constraint or design decision.

## Getting started

### Requirements

List the runtime, package manager, and any services needed to run the project locally.

### Install

\`\`\`bash
${setup}
\`\`\`

## Usage

Describe the main flow, then show the smallest useful example.

\`\`\`bash
# replace this with the real command
npm run start
\`\`\`

Add a screenshot or a short recording if the project has a visual interface.

## Project structure

\`\`\`text
.
├── src/          # application code
├── public/       # static assets
└── README.md
\`\`\`

## Contributing

Open an issue before starting significant work. Keep pull requests focused, describe the change, and include a test or a manual verification step.

## License

MIT — see [LICENSE](LICENSE) for details.
`;
  }

  function readmeFix(report) {
    if (!report.readme.found) return readmeTemplate(report);
    const existing = report.readme.content.trim();
    const additions = [];
    if (!/(getting started|installation|install|setup|quick ?start|development)/i.test(existing)) {
      const hint = getPackageHint(report);
      const setup = {
        node: 'npm install\nnpm run dev',
        python: 'python -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt',
        flutter: 'flutter pub get\nflutter run',
        rust: 'cargo build\ncargo run',
        go: 'go mod download\ngo run .',
        php: 'composer install\nphp -S localhost:8000',
        ruby: 'bundle install\nbin/dev',
        generic: 'Install the project dependencies, then start the project with its configured command.',
      }[hint];
      additions.push(`## Getting started\n\n\`\`\`bash\n${setup}\n\`\`\``);
    }
    if (!/(usage|how to use|example|screenshots?|demo)/i.test(existing)) {
      additions.push('## Usage\n\nDescribe the main flow in a few lines, then show the smallest useful command or example. Add a screenshot if the project has a visual interface.');
    }
    if (existing.length < 700) {
      additions.push('## Project structure\n\nExplain where the important code lives and why the layout is shaped that way.');
    }
    if (!additions.length) {
      additions.push('## Project structure\n\nAdd a short map of the repository so a new contributor can find the entry point quickly.');
    }
    return `${existing}\n\n---\n\n${additions.join('\n\n')}\n`;
  }

  function licenseFix(report) {
    const year = new Date().getFullYear();
    const holder = report.owner.name || report.owner.login || report.repo.owner;
    return `MIT License

Copyright (c) ${year} ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
  }

  function gitignoreFix(report) {
    const hint = getPackageHint(report);
    const blocks = {
      node: `# Dependencies
node_modules/

# Build output
dist/
build/
.next/
out/
coverage/

# Environment
.env
.env.local
.env.*.local

# Logs
*.log
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Editor and OS
.DS_Store
Thumbs.db
.vscode/
.idea/

# Cache
.cache/
.turbo/`,
      python: `# Byte-compiled files
__pycache__/
*.py[cod]

# Virtual environments
.venv/
venv/
env/

# Distribution
dist/
build/
*.egg-info/

# Environment
.env
.env.*
!.env.example

# Tests and coverage
.pytest_cache/
.coverage
htmlcov/

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      flutter: `# Flutter and Dart
.dart_tool/
.packages
build/
.flutter-plugins
.flutter-plugins-dependencies

# Environment
.env
.env.*
!.env.example

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      rust: `# Rust
/target/
**/*.rs.bk

# Environment
.env
.env.*

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      go: `# Go
/bin/
/dist/
*.test
*.out

# Environment
.env
.env.*

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      php: `# PHP
/vendor/
.phpunit.result.cache
.php-cs-fixer.cache

# Environment
.env
.env.*
!.env.example

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      ruby: `# Ruby
/.bundle/
/vendor/bundle
/log/
/tmp/
*.gem

# Environment
.env
.env.*

# Editor and OS
.DS_Store
.vscode/
.idea/`,
      generic: `# Environment
.env
.env.*
!.env.example

# Build output
dist/
build/
out/
coverage/

# Logs
*.log

# Editor and OS
.DS_Store
Thumbs.db
.vscode/
.idea/`,
    };
    return `# Generated for ${report.repo.fullName} by OrbitHub.\n# Review before committing — adjust paths to match this project.\n\n${blocks[hint]}\n`;
  }

  function securityFix(report) {
    return `# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| Latest release | Yes |
| Older releases | Best effort |

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Use GitHub's private vulnerability reporting on the **Security** tab of this repository. If that is not available, contact the maintainer directly and include:

- A short description of the issue and its impact.
- Steps to reproduce, or a minimal proof of concept.
- The version, commit, or environment where it appears.
- Any suggested remediation.

## What to expect

- Acknowledgement within 3–5 working days.
- A private channel for updates while the issue is investigated.
- Credit in the fix notes if you would like it.

## Scope

This policy covers the code in this repository. It does not cover third-party services, dependencies, or deployments that are not maintained here.
`;
  }

  function contributingFix(report) {
    return `# Contributing to ${report.repo.name}

Thanks for taking the time to improve this project. Keep changes focused and easy to review.

## Before you start

- Open an issue for anything larger than a typo or a small fix.
- Check open issues and pull requests so work is not duplicated.
- Keep the discussion in the issue until the approach is clear.

## Local setup

1. Fork the repository and clone your fork.
2. Follow the setup steps in the README.
3. Create a branch from \`${report.repo.defaultBranch}\`:

\`\`\`bash
git checkout -b feat/short-description
\`\`\`

## Making a change

- Use clear commit messages in the imperative mood.
- Keep pull requests small; one concern per pull request.
- Add or update documentation when behavior changes.
- Include a test or a manual verification step in the pull request.

## Pull request checklist

- [ ] The change is described in the pull request title and body.
- [ ] The project builds and the relevant checks pass.
- [ ] New behavior is covered by a test or a manual step.
- [ ] Screenshots are attached for visual changes.
- [ ] The README is updated if setup or usage changed.

## Review

A maintainer will review as soon as possible. Address feedback in new commits rather than force-pushing over the review history.

By contributing, you agree that your contribution is licensed under the same license as this project.
`;
  }

  function buildFixes(report) {
    const fixes = [];
    const add = (id, title, file, content, why) => {
      fixes.push({ id, title, file, content, why });
    };

    if (!report.readme.found) {
      add('readme', 'Create a complete README', 'README.md', readmeTemplate(report), 'A README is the front door of the repository. This template gives a visitor the purpose, setup path, usage example, and project structure in one pass.');
    } else if (!/(getting started|installation|install|setup|quick ?start|development)/i.test(report.readme.content) || !/(usage|how to use|example|screenshots?|demo)/i.test(report.readme.content) || report.readme.content.trim().length < 700) {
      add('readme', 'Strengthen the README', 'README.md', readmeFix(report), 'This keeps the existing README and appends only the missing pieces: a setup path, a usage example, and enough context for a first-time visitor.');
    }
    if (!report.docs.license) {
      add('license', 'Add an MIT license', 'LICENSE', licenseFix(report), 'A license makes reuse and contribution legally clear. MIT is the simplest permissive option; change it if the project needs different terms.');
    }
    if (!report.docs.gitignore) {
      add('gitignore', 'Add a project .gitignore', '.gitignore', gitignoreFix(report), 'A .gitignore keeps dependencies, build output, editor files, and local environment files out of the repository.');
    }
    if (!report.docs.security) {
      add('security', 'Add a security policy', 'SECURITY.md', securityFix(report), 'A security policy gives researchers a private reporting path instead of forcing them into a public issue.');
    }
    if (!report.docs.contributing && !report.docs.codeOfConduct) {
      add('contributing', 'Add a contribution guide', 'CONTRIBUTING.md', contributingFix(report), 'A short contribution guide sets expectations for setup, branches, review, and pull requests.');
    }
    return fixes;
  }

  async function scanRepo(options) {
    const opts = options || {};
    const { owner, repo } = opts;
    const signal = opts.signal;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : function () {};

    onProgress('Reading repository metadata', 10);
    const rawRepo = await gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { signal });

    onProgress('Reading languages and root files', 28);
    const [rawLanguages, rawContents] = await Promise.all([
      safe(gh(`/repos/${owner}/${repo}/languages`, { signal }), {}),
      safe(gh(`/repos/${owner}/${repo}/contents/`, { signal, allow404: true }), []),
    ]);

    onProgress('Reading the last 12 weeks of commits', 48);
    const since = new Date(Date.now() - 84 * 86400000).toISOString();
    const rawCommits = await safe(
      gh(`/repos/${owner}/${repo}/commits?since=${encodeURIComponent(since)}&per_page=100`, { signal }),
      []
    );

    onProgress('Reading README and community files', 66);
    const [readmeResult, releasesResult, ownerResult] = await Promise.allSettled([
      gh(`/repos/${owner}/${repo}/readme`, { signal, allow404: true }),
      gh(`/repos/${owner}/${repo}/releases?per_page=1`, { signal }),
      gh(`/users/${owner}`, { signal }),
    ]);
    if (readmeResult.status === 'rejected' && readmeResult.reason && readmeResult.reason.code === 'rate-limit') throw readmeResult.reason;
    if (releasesResult.status === 'rejected' && releasesResult.reason && releasesResult.reason.code === 'rate-limit') throw releasesResult.reason;
    if (ownerResult.status === 'rejected' && ownerResult.reason && ownerResult.reason.code === 'rate-limit') throw ownerResult.reason;

    const rawReadme = readmeResult.status === 'fulfilled' ? readmeResult.value : null;
    const rawReleases = releasesResult.status === 'fulfilled' ? releasesResult.value : [];
    const rawOwner = ownerResult.status === 'fulfilled' ? ownerResult.value : null;

    onProgress('Scoring documentation, activity, risk, and community', 84);

    const repoNormalized = normalizeRepo(rawRepo);
    const report = buildReport({
      repo: repoNormalized,
      owner: normalizeOwner(rawOwner, {
        login: repoNormalized.owner,
        name: repoNormalized.owner,
        avatar: repoNormalized.avatar,
        bio: '',
        followers: 0,
        following: 0,
        publicRepos: 0,
      }),
      languages: normalizeLanguages(rawLanguages),
      files: normalizeFiles(rawContents),
      readme: readmeInfo(rawReadme),
      commits: Array.isArray(rawCommits) ? rawCommits : [],
      releases: Array.isArray(rawReleases) ? rawReleases : [],
      demo: false,
    });

    onProgress('Preparing safe fixes and the report', 96);
    return report;
  }

  const DEMO_README = `# Portfolio

A front-end portfolio built with TypeScript, React, and a small design system. It collects selected product work, writing, and experiments in one calm, fast interface.

![Portfolio preview](./docs/preview.png)

## Highlights

- A strict grid and a compact type scale that stay readable on small screens.
- Case studies with the decision, the constraint, and the result.
- Motion that responds to intent, with a reduced-motion path.

## Getting started

\`\`\`bash
npm install
npm run dev
\`\`\`

Open the local URL printed by Vite. The site reads project content from \`src/content\`.

## Project structure

\`\`\`text
src/
├── components/   shared interface pieces
├── content/      case studies and writing
├── styles/       tokens, grid, and layout
└── main.tsx
\`\`\`

## Notes

Built as a personal site, maintained in public. The design system is intentionally small: tokens first, components second.
`;

  function demoReport() {
    const now = Date.now();
    const daysAgo = (days) => new Date(now - days * 86400000).toISOString();
    const demoRepo = {
      owner: { login: 'mohamed', type: 'User', avatar_url: '' },
      name: 'portfolio',
      full_name: 'mohamed/portfolio',
      html_url: 'https://github.com/mohamed/portfolio',
      description: 'Front-end portfolio built with TypeScript, React, and a custom design system.',
      homepage: 'https://mohamed.dev',
      stargazers_count: 128,
      forks_count: 24,
      subscribers_count: 9,
      open_issues_count: 3,
      size: 1840,
      default_branch: 'main',
      license: null,
      topics: ['portfolio', 'typescript', 'design-system'],
      archived: false,
      created_at: daysAgo(620),
      pushed_at: daysAgo(2),
      updated_at: daysAgo(1),
      language: 'TypeScript',
    };
    const files = [
      { name: 'README.md', path: 'README.md', type: 'file', size: 1780 },
      { name: 'package.json', path: 'package.json', type: 'file', size: 920 },
      { name: 'src', path: 'src', type: 'dir', size: 0 },
      { name: 'public', path: 'public', type: 'dir', size: 0 },
      { name: 'docs', path: 'docs', type: 'dir', size: 0 },
      { name: 'index.html', path: 'index.html', type: 'file', size: 640 },
      { name: 'tsconfig.json', path: 'tsconfig.json', type: 'file', size: 520 },
      { name: 'vite.config.ts', path: 'vite.config.ts', type: 'file', size: 380 },
    ];
    const raw = {
      repo: normalizeRepo(demoRepo),
      owner: {
        login: 'mohamed',
        name: 'Mohamed A.',
        avatar: '',
        bio: 'Front-end developer building calm interfaces and clear systems.',
        company: 'Independent',
        location: 'Ramallah, Palestine',
        blog: 'https://mohamed.dev',
        followers: 184,
        following: 92,
        publicRepos: 24,
        createdAt: daysAgo(1400),
      },
      languages: normalizeLanguages({
        TypeScript: 184000,
        CSS: 48000,
        HTML: 22000,
        JavaScript: 14000,
      }),
      files,
      readme: { found: true, name: 'README.md', size: DEMO_README.length, content: DEMO_README },
      weeklyTotals: [10, 10, 11, 11, 8, 8, 9, 9, 9, 10, 10, 11],
      releases: [],
      demo: true,
    };
    return buildReport(raw);
  }

  function buildIdentity(report) {
    const owner = report.owner || {};
    const languages = (report.languages || []).slice(0, 4);
    const topics = (report.repo.topics || []).slice(0, 3);
    const slots = [
      [14, 26], [82, 20], [84, 58], [18, 74], [52, 10], [30, 88], [72, 90], [10, 50],
    ];
    const nodes = [];
    languages.forEach((language, index) => {
      const slot = slots[nodes.length] || slots[index];
      nodes.push({
        label: language.name,
        value: `${Math.round(language.percent)}%`,
        color: language.color,
        x: slot[0],
        y: slot[1],
        delay: index * 70,
      });
    });
    topics.forEach((topic, index) => {
      const slot = slots[nodes.length] || [50, 50];
      nodes.push({
        label: '#' + topic,
        value: 'topic',
        color: index % 2 ? '#C8B6EC' : '#0FBF3E',
        x: slot[0],
        y: slot[1],
        delay: (languages.length + index) * 70,
      });
    });

    const top = languages[0];
    const initials = String(owner.name || owner.login || report.repo.owner)
      .split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();

    const cue = top && top.name === 'TypeScript'
      ? 'Package your strongest interface work as a reusable, documented library.'
      : top && top.name === 'Python'
        ? 'Ship one small CLI or data tool with a README a stranger can follow.'
        : top && ['CSS', 'HTML', 'SCSS'].includes(top.name)
          ? 'Turn the visual system into a documented component collection.'
          : 'Ship one public API-backed tool with a clear setup path and a live demo.';

    const profileAction = !report.repo.homepage
      ? 'Add the live link to the repository homepage field so reviewers can open the work in one click.'
      : report.repo.topics.length < 3
        ? 'Add three to six topics so the repository shows up in the right searches.'
        : 'Pin the strongest production-ready repository so your profile leads with finished work.';

    return {
      initials,
      name: owner.name || owner.login || report.repo.owner,
      login: owner.login || report.repo.owner,
      avatar: owner.avatar || '',
      bio: owner.bio || '',
      nodes,
      notes: [
        {
          label: 'Strongest signal',
          text: top ? `${top.name} leads ${Math.round(top.percent)}% of the codebase${topics.length ? `, with ${topics.slice(0, 2).map((topic) => '#' + topic).join(' and ')} framing the work.` : '.'}` : 'Not enough language data yet. Push a few files to start the signal.',
        },
        { label: 'Next project cue', text: cue },
        { label: 'Profile action', text: profileAction },
      ],
    };
  }

  function exportMarkdown(report) {
    const lines = [];
    lines.push(`# OrbitHub report — ${report.repo.fullName}`);
    lines.push('');
    lines.push(`> Generated ${new Date(report.scannedAt).toLocaleString()} · ${report.mode === 'live' ? 'Live public data' : 'Sample report'} · Read-only scan`);
    lines.push('');
    lines.push(`**Health score:** ${report.score}/100 — ${report.verdict}`);
    lines.push('');
    if (report.repo.description) lines.push(`**About:** ${report.repo.description}`);
    lines.push(`**Repository:** ${report.repo.url}`);
    if (report.repo.homepage) lines.push(`**Homepage:** ${report.repo.homepage}`);
    lines.push(`**Default branch:** ${report.repo.defaultBranch}`);
    lines.push('');
    lines.push('## Signals');
    lines.push('');
    lines.push('| Signal | Score | What it reads |');
    lines.push('| --- | --- | --- |');
    report.metrics.forEach((metric) => {
      lines.push(`| ${metric.label} | ${metric.score}/100 | ${metric.checks.map((check) => check.label).join(', ')} |`);
    });
    lines.push('');
    lines.push('## Findings');
    lines.push('');
    if (!report.findings.length) {
      lines.push('No blocking findings. The repository reads clearly on the signals OrbitHub checks.');
    } else {
      lines.push('| Severity | Finding | Why it matters |');
      lines.push('| --- | --- | --- |');
      report.findings.forEach((finding) => {
        lines.push(`| ${finding.severity.toUpperCase()} | ${finding.title} | ${finding.detail} |`);
      });
    }
    lines.push('');
    lines.push('## Languages');
    lines.push('');
    if (report.languages.length) {
      report.languages.slice(0, 8).forEach((language) => {
        lines.push(`- ${language.name}: ${language.percent}%`);
      });
    } else {
      lines.push('No language data reported.');
    }
    lines.push('');
    lines.push('## Safe plan');
    lines.push('');
    lines.push(`Preview branch: \`orbithub/preview\` — main stays untouched.`);
    lines.push('');
    if (report.fixes.length) {
      report.fixes.forEach((fix) => {
        lines.push(`- [ ] Add \`${fix.file}\` — ${fix.why}`);
      });
    } else {
      lines.push('No generated files needed. Review the findings manually.');
    }
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('OrbitHub is an independent student project at Birzeit University. It is not affiliated with or endorsed by GitHub, Inc. The scan used public GitHub REST API data only; nothing was written to the repository.');
    lines.push('');
    return lines.join('\n');
  }

  window.OrbitHub = {
    parseRepoInput,
    scanRepo,
    demoReport,
    buildIdentity,
    exportMarkdown,
    getToken,
    setToken,
    removeToken,
    getRateLimit: () => Object.assign({}, rateLimit),
    formatNumber,
    timeAgo,
    formatBytes,
    OrbitError,
    LANG_COLORS,
  };
})();
