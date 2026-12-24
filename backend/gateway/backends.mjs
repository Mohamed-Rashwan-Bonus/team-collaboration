// OrbitHub local gateway: adapters for the team backend modules.
// Every module below runs the team's own source (compiled C++ cores and guards,
// TypeScript modules imported from their repos). This file only moves data between them.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const gatewayDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(gatewayDir, '..');
const siteDir = path.resolve(backendDir, '..', 'team-collaboration');

const xrayDir = path.join(backendDir, 'orbithub-xray');
const branchDir = path.join(backendDir, 'orbithub-branch');
const branchTsDir = path.join(branchDir, 'ts');
const identityDir = path.join(backendDir, 'orbithub-identity');
const profileDir = path.join(backendDir, 'orbithub-profile');
const profileCoreDir = path.join(backendDir, 'orbithub-profile-core');
const secretDir = path.join(backendDir, 'orbithub-secret-scanner');

const BIN = {
  branch: path.join(branchDir, 'cpp', 'bin', process.platform === 'win32' ? 'branch.exe' : 'branch'),
  identity: path.join(identityDir, 'cpp', 'bin', process.platform === 'win32' ? 'identity.exe' : 'identity'),
  profileCore: path.join(gatewayDir, 'bin', process.platform === 'win32' ? 'profile-core.exe' : 'profile-core'),
  secretScanner: path.join(gatewayDir, 'bin', process.platform === 'win32' ? 'secret-scanner.exe' : 'secret-scanner'),
};

const USER_AGENT = 'OrbitHub-Local-Gateway';
const API = 'https://api.github.com';
const TOKEN = () => String(process.env.GITHUB_TOKEN || '').trim();
const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */
export function parseRepo(value) {
  const raw = String(value || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '');
  const match = raw.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
  if (!match) throw badRequest('Write the repo as owner/repo');
  return { owner: match[1], repo: match[2], fullName: `${match[1]}/${match[2]}` };
}

export function parseUsername(value) {
  const username = String(value || '').trim();
  if (!USERNAME_RE.test(username)) throw badRequest('Write a valid GitHub username');
  return username;
}

export class GatewayError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'GatewayError';
    this.status = status;
  }
}

function badRequest(message) {
  return new GatewayError(400, message);
}

function githubError(error) {
  if (error instanceof GatewayError) return error;
  const name = error && error.name;
  const message = error && error.message ? String(error.message) : '';
  if (name === 'CoreUnavailableError') {
    return new GatewayError(503, 'The Branch C++ safety gate is not available');
  }
  if (name === 'GitHubApiExecutionError' || (error && error.code === 'GITHUB_API_ERROR')) {
    // Branch wraps Octokit failures in its own 502 error, so read the wrapped message.
    if (/rate limit|quota|secondary rate|abuse|\b403\b|\b429\b/i.test(message)) {
      return new GatewayError(429, 'GitHub limit reached. Wait a minute, or add GITHUB_TOKEN to backend/gateway/.env');
    }
    if (/\b404\b|not found/i.test(message)) {
      return new GatewayError(404, 'Not found on GitHub, or it is private');
    }
    if (/timeout|timed out|aborted/i.test(message)) {
      return new GatewayError(504, 'GitHub took too long to answer for the Branch preview');
    }
    return new GatewayError(502, 'GitHub API request failed for the Branch preview');
  }
  // Branch planner rejections (validation, protected path, unsafe operation) keep their own status.
  if (typeof (error && error.code) === 'string' && Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode <= 599) {
    return new GatewayError(error.statusCode, message || 'The Branch planner refused this repository');
  }
  const status = error && (error.status || error.statusCode);
  if (status === 404 || status === 422) {
    return new GatewayError(404, 'Not found on GitHub, or it is private');
  }
  if (status === 403 || status === 429) {
    return new GatewayError(429, 'GitHub limit reached. Wait a minute, or add GITHUB_TOKEN to backend/gateway/.env');
  }
  return new GatewayError(500, 'The backend module failed, try again in a moment');
}

function runProcess(executable, args, options = {}) {
  const { cwd, input = '', timeoutMs = 30_000 } = options;
  return new Promise((resolve, reject) => {
    if (!existsSync(executable)) {
      reject(new GatewayError(503, 'The compiled backend binary is missing. Run the build step in the README.'));
      return;
    }
    const child = spawn(executable, args, { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const stdout = [];
    const stderr = [];
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill();
      reject(new GatewayError(504, 'The backend module timed out'));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new GatewayError(503, 'The backend module could not start'));
    });
    child.on('close', (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const out = Buffer.concat(stdout).toString('utf8');
      if (code !== 0) {
        const detail = Buffer.concat(stderr).toString('utf8').trim();
        reject(new GatewayError(502, detail ? `Backend module failed: ${detail.slice(0, 300)}` : 'Backend module failed'));
        return;
      }
      resolve(out);
    });
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

const cache = new Map();
const inflight = new Map();

function cached(key, ttlMs, fn) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.value;
  if (inflight.has(key)) return inflight.get(key);
  const promise = Promise.resolve()
    .then(fn)
    .then((value) => {
      cache.set(key, { value, expires: Date.now() + ttlMs });
      if (cache.size > 120) cache.delete(cache.keys().next().value);
      inflight.delete(key);
      return value;
    })
    .catch((error) => {
      inflight.delete(key);
      throw error;
    });
  inflight.set(key, promise);
  return promise;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

/* --------------------------------------------------------------------------
   GitHub REST / raw helpers
   -------------------------------------------------------------------------- */
async function githubRequest(pathname, options = {}) {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: options.accept || 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = options.token ?? TOKEN();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(API + pathname, { headers, signal: AbortSignal.timeout(options.timeoutMs || 15_000) });
  } catch (error) {
    throw new GatewayError(502, 'GitHub could not be reached');
  }
  if (!response.ok) {
    let message = '';
    try {
      const body = await response.json();
      message = body && body.message ? body.message : '';
    } catch (error) {
      message = '';
    }
    const failure = new Error(message || `GitHub ${response.status}`);
    failure.status = response.status;
    throw failure;
  }
  return response.json();
}

function githubJson(pathname, options) {
  return cached(`gh:${pathname}`, 10 * 60_000, () => githubRequest(pathname, options));
}

async function githubRaw(owner, repo, ref, filePath) {
  const encodedPath = String(filePath).split('/').map(encodeURIComponent).join('/');
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(ref)}/${encodedPath}`;
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const text = await response.text();
    if (text.includes('\u0000')) return null;
    return text;
  } catch (error) {
    return null;
  }
}

async function githubUser(username) {
  return githubJson(`/users/${encodeURIComponent(username)}`);
}

async function githubUserRepos(username) {
  return githubJson(`/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&direction=desc&type=owner`);
}

const PINNED_RE = /class="repo"[^>]*>\s*([^<]+?)\s*<\/span>/g;

async function pinnedRepoNames(username) {
  return cached(`pinned:${username.toLowerCase()}`, 10 * 60_000, async () => {
    try {
      const response = await fetch(`https://github.com/${encodeURIComponent(username)}`, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return [];
      const html = await response.text();
      const names = [];
      for (const match of html.matchAll(PINNED_RE)) {
        const name = match[1].trim();
        if (name && !names.includes(name)) names.push(name);
      }
      return names.slice(0, 6);
    } catch (error) {
      return [];
    }
  });
}

function parseDependencies(packageJson, requirementsTxt) {
  const deps = new Set();
  if (packageJson) {
    try {
      const parsed = JSON.parse(packageJson);
      const all = { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
      Object.keys(all).forEach((name) => deps.add(name.toLowerCase()));
    } catch (error) {
      // The file is not valid JSON; the identity engine only needs real names.
    }
  }
  if (requirementsTxt) {
    for (const line of requirementsTxt.split(/\r?\n/)) {
      const name = line.split(/[\s=<>~!#;,[\]]/)[0].trim().toLowerCase();
      if (name && !name.startsWith('-')) deps.add(name);
    }
  }
  return [...deps];
}

/* --------------------------------------------------------------------------
   Shared profile/identity input
   -------------------------------------------------------------------------- */
const REST_REPO_LIMIT = 8;

async function identityDataRest(username) {
  const [user, repos, pinned] = await Promise.all([
    githubUser(username),
    githubUserRepos(username),
    pinnedRepoNames(username),
  ]);
  if (!user || !user.login) throw new GatewayError(404, 'GitHub user not found');
  const candidates = (Array.isArray(repos) ? repos : [])
    .filter((repo) => repo && !repo.fork)
    .slice(0, REST_REPO_LIMIT);

  const enriched = await mapLimit(candidates, 4, async (repo) => {
    let languages = {};
    try {
      languages = await githubJson(`/repos/${encodeURIComponent(username)}/${encodeURIComponent(repo.name)}/languages`);
    } catch (error) {
      if (error.status === 403 || error.status === 429) throw error;
    }
    const [packageJson, requirementsTxt] = await Promise.all([
      githubRaw(username, repo.name, 'HEAD', 'package.json'),
      githubRaw(username, repo.name, 'HEAD', 'requirements.txt'),
    ]);
    return {
      name: repo.name,
      isFork: Boolean(repo.fork),
      pushedAt: repo.pushed_at || '',
      languages: languages && typeof languages === 'object' ? languages : {},
      dependencies: parseDependencies(packageJson, requirementsTxt),
    };
  });

  const profile = {
    hasAvatar: Boolean(user.avatar_url),
    bio: user.bio || '',
    pinnedReposCount: pinned.length,
    hasTopics: (Array.isArray(repos) ? repos : []).some((repo) => Array.isArray(repo.topics) && repo.topics.length > 0),
  };

  return { profile, repositories: enriched, pinned, source: 'rest' };
}

async function identityData(username) {
  if (TOKEN()) {
    try {
      const ts = await loadIdentityTs();
      const data = await ts.fetchGitHubIdentityData(username, TOKEN());
      const pinned = await pinnedRepoNames(username);
      if (data.profile) data.profile.pinnedReposCount = pinned.length || data.profile.pinnedReposCount || 0;
      return { ...data, pinned, source: 'graphql' };
    } catch (error) {
      if (error && error.status === 404) throw error;
      // A token without GraphQL access, or a transient GraphQL error: use the public REST data.
    }
  }
  return identityDataRest(username);
}

function profileFromRest(user, repos, pinned) {
  const sorted = (Array.isArray(repos) ? repos : [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
    .slice(0, 50);
  return {
    username: user.login,
    name: user.name ?? null,
    bio: user.bio ?? null,
    avatarUrl: user.avatar_url,
    company: user.company ?? null,
    location: user.location ?? null,
    blog: user.blog ?? null,
    twitterUsername: user.twitter_username ?? null,
    followersCount: user.followers ?? 0,
    followingCount: user.following ?? 0,
    totalRepositoriesCount: user.public_repos ?? sorted.length,
    repositories: sorted.map((repo) => ({
      name: repo.name,
      description: repo.description ?? null,
      url: repo.html_url,
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      isFork: Boolean(repo.fork),
      primaryLanguage: repo.language ?? null,
      languages: repo.language ? [{ name: repo.language, bytes: 0 }] : [],
      topics: Array.isArray(repo.topics) ? repo.topics : [],
    })),
    fetchedAt: new Date().toISOString(),
    pinned,
  };
}

/* --------------------------------------------------------------------------
   Branch: preview only. Their TypeScript planner + C++17 guard, read-only GitHub.
   -------------------------------------------------------------------------- */
let branchModulePromise = null;

async function loadBranch() {
  if (!branchModulePromise) {
    branchModulePromise = (async () => {
      const [{ PlanService }, { TypeScriptCoreClient, NativeGuardClient }] = await Promise.all([
        import(pathToFileURL(path.join(branchTsDir, 'src', 'modules', 'branch', 'planner', 'PlanService.ts')).href),
        import(pathToFileURL(path.join(branchTsDir, 'src', 'modules', 'branch', 'core', 'CoreClient.ts')).href),
      ]);
      const require = createRequire(path.join(branchTsDir, 'package.json'));
      const { Octokit } = require('@octokit/rest');
      return { PlanService, TypeScriptCoreClient, NativeGuardClient, Octokit };
    })();
  }
  return branchModulePromise;
}

const BRANCH_PREVIEW_TIMEOUT_MS = 20_000;

function withTimeout(promise, ms, message) {
  let timer;
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new GatewayError(504, message)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

export async function runBranchPreview(fullName, baseBranch) {
  const { owner, repo } = parseRepo(fullName);
  const key = `branch:${owner}/${repo}:${baseBranch || ''}`.toLowerCase();
  return cached(key, 5 * 60_000, async () => {
    try {
      const { PlanService, TypeScriptCoreClient, NativeGuardClient, Octokit } = await loadBranch();
      const octokit = new Octokit(TOKEN() ? { auth: TOKEN() } : {});
      const plans = new PlanService(new TypeScriptCoreClient(new NativeGuardClient(BIN.branch)));
      const plan = await withTimeout(
        plans.createPlan(octokit, {
          owner,
          repo,
          ...(baseBranch ? { baseBranch } : {}),
        }),
        BRANCH_PREVIEW_TIMEOUT_MS,
        'The Branch preview took too long for this repository'
      );
      return {
        engine: 'orbithub-branch',
        mode: 'preview',
        generatedAt: new Date().toISOString(),
        plan,
      };
    } catch (error) {
      throw githubError(error);
    }
  });
}

/* --------------------------------------------------------------------------
   Identity: their TS pipeline + compiled C++ engine.
   -------------------------------------------------------------------------- */
let identityTsPromise = null;

function loadIdentityTs() {
  if (!identityTsPromise) {
    identityTsPromise = import(pathToFileURL(path.join(identityDir, 'ts', 'index.ts')).href);
  }
  return identityTsPromise;
}

async function runIdentityCore(payloadJson) {
  const dir = mkdtempSync(path.join(tmpdir(), 'orbithub-identity-'));
  try {
    mkdirSync(path.join(dir, 'schemas'), { recursive: true });
    writeFileSync(path.join(dir, 'schemas', 'input.schema.json'), payloadJson, 'utf8');
    const stdout = await runProcess(BIN.identity, [], { cwd: dir, timeoutMs: 20_000 });
    return JSON.parse(stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function runIdentity(rawUsername) {
  const username = parseUsername(rawUsername);
  const key = `identity:${username.toLowerCase()}`;
  return cached(key, 5 * 60_000, async () => {
    try {
      const ts = await loadIdentityTs();
      const data = await identityData(username);
      const payloadJson = ts.buildAnalysisPayload(username, data.profile, data.repositories);
      const analysis = await runIdentityCore(payloadJson);
      const report = ts.prepareIdentityReport(username, data.profile, data.repositories, analysis);
      return {
        engine: 'orbithub-identity',
        username,
        source: data.source,
        repositoriesAnalyzed: data.repositories.length,
        pinnedRepoNames: data.pinned || [],
        analysis: report.analysis,
        roadmap: report.roadmap,
        readmeMarkdown: report.readmeMarkdown,
        generatedAt: new Date().toISOString(),
      };
    } catch (error) {
      throw githubError(error);
    }
  });
}

/* --------------------------------------------------------------------------
   Profile: their GraphQL pipeline when a token exists, REST fallback otherwise,
   plus their Profile Core C++ checklist.
   -------------------------------------------------------------------------- */
let profileTsPromise = null;

function loadProfileTs() {
  if (!profileTsPromise) {
    profileTsPromise = import(pathToFileURL(path.join(profileDir, 'src', 'fetchprofiledata.ts')).href);
  }
  return profileTsPromise;
}

function profileCoreInput(profile) {
  const repos = Array.isArray(profile.repositories) ? profile.repositories : [];
  const pinned = new Set(profile.pinned || []);
  const pinnedRepos = repos.filter((repo) => pinned.has(repo.name));
  const top = repos.filter((repo) => !pinned.has(repo.name)).slice(0, Math.max(0, 12 - pinnedRepos.length));
  const chosen = [...pinnedRepos, ...top].slice(0, 12);
  const lines = [
    profile.username || '',
    profile.avatarUrl || '',
    String(profile.bio || '').replace(/[\r\n\t]+/g, ' '),
    String(profile.location || '').replace(/[\r\n\t]+/g, ' '),
    String(chosen.length),
    ...chosen.map((repo) => [
      pinned.has(repo.name) ? '1' : '0',
      String(repo.name || '').replace(/[\r\n\t]+/g, ' '),
      String(repo.description || '').replace(/[\r\n\t]+/g, ' '),
      (Array.isArray(repo.topics) ? repo.topics : []).map((topic) => String(topic).replace(/[,\r\n\t]+/g, ' ')).join(','),
    ].join('\t')),
  ];
  return { input: lines.join('\n') + '\n', repositories: chosen };
}

export async function runProfile(rawUsername) {
  const username = parseUsername(rawUsername);
  const key = `profile:${username.toLowerCase()}`;
  return cached(key, 5 * 60_000, async () => {
    try {
      let profile;
      let source = 'rest';
      let rateLimit = null;
      if (TOKEN()) {
        try {
          const { fetchProfileData } = await loadProfileTs();
          const result = await fetchProfileData(username);
          profile = result.profile;
          source = result.source;
          rateLimit = result.rateLimit;
        } catch (error) {
          if (error && error.status === 404) throw error;
          // GraphQL is unavailable with this token; use public REST below.
        }
      }
      if (!profile) {
        const [user, repos, pinned] = await Promise.all([
          githubUser(username),
          githubUserRepos(username),
          pinnedRepoNames(username),
        ]);
        if (!user || !user.login) throw new GatewayError(404, 'GitHub user not found');
        profile = profileFromRest(user, repos, pinned);
      } else {
        const pinned = await pinnedRepoNames(username);
        const topicsByName = new Map(
          (await githubUserRepos(username).catch(() => [])).map((repo) => [repo.name, Array.isArray(repo.topics) ? repo.topics : []]),
        );
        profile.repositories = (profile.repositories || []).map((repo) => ({
          ...repo,
          topics: topicsByName.get(repo.name) || [],
        }));
        profile.pinned = pinned;
      }

      const core = profileCoreInput(profile);
      const stdout = await runProcess(BIN.profileCore, [], { input: core.input, timeoutMs: 15_000 });
      const checklist = JSON.parse(stdout);
      return {
        engine: 'orbithub-profile',
        source,
        rateLimit,
        profile,
        checklist: {
          engine: 'orbithub-profile-core',
          thresholds: {
            avatar: 'non-empty',
            bio: 'non-empty',
            pinned: 3,
            topics: 'every checked repo needs a description and topics',
          },
          ...checklist,
        },
        generatedAt: new Date().toISOString(),
      };
    } catch (error) {
      throw githubError(error);
    }
  });
}

/* --------------------------------------------------------------------------
   Secret Scanner: their C++ scanner over selected repo text files.
   -------------------------------------------------------------------------- */
const SECRET_FILE_LIMIT = 36;
const SECRET_BYTES_LIMIT = 600 * 1024;
const SECRET_FILE_BYTES = 64 * 1024;
const SKIP_NAMES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'composer.lock', 'cargo.lock',
  'poetry.lock', 'gemfile.lock', 'go.sum', '.ds_store',
]);
const SKIP_EXT = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'bmp', 'svg', 'woff', 'woff2', 'ttf', 'otf', 'eot',
  'pdf', 'zip', 'gz', 'tgz', 'tar', 'rar', '7z', 'jar', 'exe', 'dll', 'so', 'dylib', 'bin', 'wasm', 'mp3',
  'mp4', 'mov', 'avi', 'webm', 'lock', 'map', 'snap', 'pdb', 'class', 'o', 'obj',
]);
const SKIP_SEGMENTS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'vendor', '.next', '.cache']);

function secretScore(filePath) {
  const base = filePath.split('/').pop() || filePath;
  const lower = base.toLowerCase();
  let score = 0;
  if (lower === '.env' || lower.startsWith('.env.') || lower.includes('.env.')) score += 100;
  if (/secret|credential|password|token|api[-_]?key|private[-_]?key/.test(lower)) score += 80;
  if (/\.(pem|key|p12|pfx|jks|keystore|ppk)$/.test(lower)) score += 90;
  if (/\.(ya?ml|json|toml|ini|cfg|conf|properties|env|txt|md)$/.test(lower)) score += 30;
  if (/\.(js|mjs|cjs|ts|tsx|jsx|py|rb|php|go|java|kt|swift|cs|cpp|c|h|hpp|sh|ps1)$/.test(lower)) score += 20;
  if (lower === 'dockerfile' || lower === '.npmrc' || lower === '.pypirc' || lower === '.netrc') score += 70;
  return score;
}

function secretCandidates(tree) {
  const files = [];
  let skipped = 0;
  for (const entry of tree) {
    if (!entry || entry.type !== 'blob' || !entry.path || !entry.sha) continue;
    const filePath = entry.path;
    const segments = filePath.split('/');
    if (segments.some((segment) => SKIP_SEGMENTS.has(segment))) continue;
    const base = segments[segments.length - 1].toLowerCase();
    if (SKIP_NAMES.has(base)) continue;
    const ext = base.includes('.') ? base.split('.').pop() : '';
    if (SKIP_EXT.has(ext) || base.endsWith('.min.js') || base.endsWith('.min.css')) continue;
    if (!entry.size || entry.size > SECRET_FILE_BYTES) { skipped += 1; continue; }
    files.push({ path: filePath, sha: entry.sha, size: entry.size, score: secretScore(filePath) });
  }
  files.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  let total = 0;
  const chosen = [];
  for (const file of files) {
    if (chosen.length >= SECRET_FILE_LIMIT || total + file.size > SECRET_BYTES_LIMIT) break;
    chosen.push(file);
    total += file.size;
  }
  return { chosen, skipped, truncated: chosen.length < files.length };
}

function safeRelative(filePath) {
  const parts = filePath.split('/').filter((part) => part && part !== '.' && part !== '..');
  return parts.join('/');
}

export async function runSecretScan(fullName) {
  const { owner, repo } = parseRepo(fullName);
  const key = `secrets:${owner}/${repo}`.toLowerCase();
  return cached(key, 5 * 60_000, async () => {
    try {
      const info = await githubJson(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
      const branch = info.default_branch || 'main';
      const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');
      const ref = await githubJson(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodedBranch}`);
      const commitSha = ref.object.sha;
      const treeResponse = await githubJson(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(commitSha)}?recursive=1`);
      const tree = Array.isArray(treeResponse.tree) ? treeResponse.tree : [];
      const { chosen, skipped, truncated } = secretCandidates(tree);

      const dir = mkdtempSync(path.join(tmpdir(), 'orbithub-secrets-'));
      let scannedBytes = 0;
      let scannedFiles = 0;
      try {
        const contents = await mapLimit(chosen, 5, async (file) => {
          const text = await githubRaw(owner, repo, commitSha, file.path);
          return { ...file, text };
        });
        for (const file of contents) {
          if (typeof file.text !== 'string') continue;
          const relative = safeRelative(file.path);
          if (!relative) continue;
          const target = path.join(dir, ...relative.split('/'));
          mkdirSync(path.dirname(target), { recursive: true });
          writeFileSync(target, file.text, 'utf8');
          scannedFiles += 1;
          scannedBytes += Buffer.byteLength(file.text, 'utf8');
        }
        if (scannedFiles === 0) {
          return {
            engine: 'orbithub-secret-scanner',
            commit: commitSha.slice(0, 10),
            scannedFiles: 0,
            scannedBytes: 0,
            skipped,
            truncated,
            rules: 7,
            findings: [],
            generatedAt: new Date().toISOString(),
          };
        }
        const stdout = await runProcess(BIN.secretScanner, ['.'], { cwd: dir, timeoutMs: 25_000 });
        const result = JSON.parse(stdout);
        const findings = (Array.isArray(result.findings) ? result.findings : [])
          .map((finding) => ({
            ...finding,
            file: String(finding.file || '').replace(/\\/g, '/').replace(/^\.\//, ''),
          }))
          .filter((finding) => finding.file)
          .slice(0, 200);
        return {
          engine: 'orbithub-secret-scanner',
          commit: commitSha.slice(0, 10),
          scannedFiles,
          scannedBytes,
          skipped,
          truncated,
          rules: result.rules,
          entropyAnalyzer: Boolean(result.entropyAnalyzer),
          findings,
          generatedAt: new Date().toISOString(),
        };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    } catch (error) {
      throw githubError(error);
    }
  });
}

/* --------------------------------------------------------------------------
   Module status for /api/health
   -------------------------------------------------------------------------- */
function has(pathname) {
  return existsSync(pathname);
}

function depsInstalled(dir) {
  return has(path.join(dir, 'node_modules'));
}

export function moduleStatus() {
  const xrayReady = has(path.join(xrayDir, 'src', 'xray.ts')) && has(path.join(xrayDir, 'wasm', 'xray.wasm')) && depsInstalled(xrayDir);
  const branchReady = has(BIN.branch) && has(path.join(branchTsDir, 'node_modules', '@octokit', 'rest'));
  const identityReady = has(BIN.identity) && has(path.join(identityDir, 'ts', 'index.ts'));
  const profileReady = has(BIN.profileCore) && depsInstalled(profileDir);
  const secretReady = has(BIN.secretScanner);
  return {
    'orbithub-xray': {
      status: xrayReady ? 'ready' : 'needs-deps',
      routes: ['/api/xray'],
      note: xrayReady ? 'TypeScript + Wasm core runs as-is' : 'Run npm install in backend/orbithub-xray',
    },
    'orbithub-branch': {
      status: branchReady ? 'ready' : 'needs-build',
      routes: branchReady ? ['/api/branch/preview'] : [],
      note: branchReady
        ? 'TypeScript planner + C++17 guard run preview-only. Execute and rollback stay in the repo API and need a GitHub App and PostgreSQL.'
        : 'Build backend/orbithub-branch/cpp/bin/branch and install backend/orbithub-branch/ts dependencies',
    },
    'orbithub-identity': {
      status: identityReady ? 'ready' : 'needs-build',
      routes: identityReady ? ['/api/identity'] : [],
      note: identityReady
        ? 'C++ engine + TS report run with public REST data. A GITHUB_TOKEN switches it to the team GraphQL query.'
        : 'Build backend/orbithub-identity/cpp/bin/identity',
    },
    'orbithub-profile': {
      status: profileReady ? 'ready' : 'needs-deps',
      routes: profileReady ? ['/api/profile'] : [],
      note: profileReady
        ? 'GraphQL pipeline with GITHUB_TOKEN, public REST fallback without it.'
        : 'Run npm install in backend/orbithub-profile and build the Profile Core adapter',
    },
    'orbithub-profile-core': {
      status: has(BIN.profileCore) ? 'ready' : 'needs-build',
      routes: [],
      note: has(BIN.profileCore) ? 'C++ checklist runs inside /api/profile' : 'Build backend/gateway/bin/profile-core',
    },
    'orbithub-secret-scanner': {
      status: secretReady ? 'ready' : 'needs-build',
      routes: secretReady ? ['/api/secrets'] : [],
      note: secretReady
        ? 'C++ scanner runs over selected text files from the repo tree'
        : 'Build backend/gateway/bin/secret-scanner',
    },
  };
}

export { siteDir };
