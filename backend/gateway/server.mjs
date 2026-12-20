// OrbitHub local gateway
// Serves team-collaboration/ as the static site and mounts the team backend modules under /api.
// Run with: node --import tsx server.mjs   (cwd: backend/gateway)
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  GatewayError,
  moduleStatus,
  parseRepo,
  parseUsername,
  runBranchPreview,
  runIdentity,
  runProfile,
  runSecretScan,
} from './backends.mjs';

const gatewayDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(gatewayDir, '..');
const projectDir = path.resolve(backendDir, '..');

function defaultSiteDir() {
  const sibling = path.join(projectDir, 'team-collaboration');
  if (existsSync(path.join(sibling, 'index.html'))) return sibling;
  if (existsSync(path.join(projectDir, 'index.html'))) return projectDir;
  return sibling;
}

const siteDir = path.resolve(process.env.SITE_DIR || defaultSiteDir());
const xrayDir = path.join(backendDir, 'orbithub-xray');

try {
  loadEnvFile(path.join(gatewayDir, '.env'));
} catch (error) {
  // No backend/gateway/.env yet: the gateway runs with public GitHub data.
}

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/* --------------------------------------------------------------------------
   X-Ray backend (backend/orbithub-xray, TypeScript + committed Wasm core)
   -------------------------------------------------------------------------- */
let xrayModulePromise = null;

function loadXray() {
  if (!xrayModulePromise) {
    const entry = pathToFileURL(path.join(xrayDir, 'src', 'xray.ts')).href;
    xrayModulePromise = import(entry);
  }
  return xrayModulePromise;
}

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const rateBuckets = new Map();

function rateAllowed(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= MAX_REQUESTS;
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || 'unknown';
}

function handleXrayError(res, error) {
  const name = error && error.name;
  const status = error && error.status;
  if (name === 'ZodError') {
    return sendJson(res, 400, { error: 'Write the repo as owner/repo' });
  }
  if (status === 404 || status === 422) {
    return sendJson(res, 404, { error: 'Repo not found, or it is private' });
  }
  if (status === 403 || status === 429) {
    return sendJson(res, 429, { error: 'GitHub limit reached, try again later' });
  }
  console.error('xray failed:', error && error.message ? error.message : error);
  return sendJson(res, 500, { error: 'X-Ray failed, try again in a moment' });
}

function sendBackendError(res, error) {
  if (error instanceof GatewayError) {
    return sendJson(res, error.status, { error: error.message });
  }
  console.error('backend failed:', error && error.message ? error.message : error);
  return sendJson(res, 500, { error: 'Backend module failed, try again in a moment' });
}

function ownerFromQuery(url) {
  const username = String(url.searchParams.get('username') || '').trim();
  if (username) return parseUsername(username);
  const repo = String(url.searchParams.get('repo') || '').trim();
  if (repo) return parseRepo(repo).owner;
  throw new GatewayError(400, 'Pass username=owner or repo=owner/repo');
}

async function runModule(res, task) {
  try {
    return sendJson(res, 200, await task());
  } catch (error) {
    return sendBackendError(res, error);
  }
}

async function handleApi(req, res, url) {
  const route = url.pathname;

  if (route === '/api/health') {
    const modules = moduleStatus();
    const ready = Object.values(modules).every((info) => info.status === 'ready');
    return sendJson(res, 200, {
      ok: true,
      service: 'orbithub-local-gateway',
      xray: { ready: modules['orbithub-xray'].status === 'ready' },
      allReady: ready,
      modules,
    });
  }

  if (route === '/api/xray') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'Use GET' });
    }
    const repo = String(url.searchParams.get('repo') || '').trim();
    if (!repo) return sendJson(res, 400, { error: 'Write the repo as owner/repo' });
    if (!rateAllowed(clientIp(req))) {
      return sendJson(res, 429, { error: 'Too many requests, wait a minute' });
    }
    try {
      const { runXray } = await loadXray();
      const result = await runXray(repo);
      return sendJson(res, 200, result);
    } catch (error) {
      return handleXrayError(res, error);
    }
  }

  const moduleRoutes = new Set(['/api/branch/preview', '/api/identity', '/api/profile', '/api/secrets']);
  if (moduleRoutes.has(route)) {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Use GET' });
    if (!rateAllowed(clientIp(req))) {
      return sendJson(res, 429, { error: 'Too many requests, wait a minute' });
    }
    if (route === '/api/branch/preview') {
      const repo = String(url.searchParams.get('repo') || '').trim();
      if (!repo) return sendJson(res, 400, { error: 'Write the repo as owner/repo' });
      const base = String(url.searchParams.get('base') || '').trim() || undefined;
      return runModule(res, async () => {
        const { owner, repo: name } = parseRepo(repo);
        return runBranchPreview(`${owner}/${name}`, base);
      });
    }
    if (route === '/api/identity') {
      return runModule(res, async () => runIdentity(ownerFromQuery(url)));
    }
    if (route === '/api/profile') {
      return runModule(res, async () => runProfile(ownerFromQuery(url)));
    }
    if (route === '/api/secrets') {
      const repo = String(url.searchParams.get('repo') || '').trim();
      if (!repo) return sendJson(res, 400, { error: 'Write the repo as owner/repo' });
      return runModule(res, async () => {
        const { owner, repo: name } = parseRepo(repo);
        return runSecretScan(`${owner}/${name}`);
      });
    }
  }

  return sendJson(res, 404, { error: 'Unknown API route' });
}

/* --------------------------------------------------------------------------
   Static site (team-collaboration/)
   -------------------------------------------------------------------------- */
function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Method not allowed');
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (error) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Bad request');
  }

  if (pathname === '/' || pathname === '') pathname = '/index.html';

  // Never expose repository internals through the local server.
  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '.git' || segment === '.github' || segment === 'node_modules')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }

  const target = path.resolve(siteDir, '.' + pathname);
  if (target !== siteDir && !target.startsWith(siteDir + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  let filePath = target;
  try {
    const info = statSync(filePath);
    if (info.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      statSync(filePath);
    }
  } catch (error) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }

  const ext = path.extname(filePath).toLowerCase();
  const stat = statSync(filePath);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(filePath).pipe(res);
}

/* --------------------------------------------------------------------------
   Server
   -------------------------------------------------------------------------- */
const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    console.error('gateway error:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Gateway error' });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`OrbitHub local gateway: http://${HOST}:${PORT}/`);
  const modules = moduleStatus();
  for (const [name, info] of Object.entries(modules)) {
    console.log(`  ${name}: ${info.status}${info.routes.length ? ' ' + info.routes.join(', ') : ''}`);
  }
});
