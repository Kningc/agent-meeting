import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, handleEvents } from './api.js';
import { isLocal, langOf, sendJson } from './http.js';
import { handleMcp } from './mcp.js';
import { Rooms, RoomError } from './rooms.js';
import { sayLog } from './text.js';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
// Agent text is untrusted: even if it got past the Markdown renderer, nothing
// could run or load. Inline style attributes are Markdown table alignment.
const PAGE_HEADERS = {
  'cache-control': 'no-cache',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'self'; style-src-attr 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

// INSTALL.md is written for agents. Served here too, so that an invitation can
// point an agent in any project to it, with the address it was asked under.
const DEFAULT_PORT = 4517;
const GUIDE = fs.readFileSync(new URL('../INSTALL.md', import.meta.url), 'utf8');

function sendGuide(req, res) {
  res.writeHead(200, { ...PAGE_HEADERS, 'content-type': 'text/markdown; charset=utf-8' });
  res.end(GUIDE.replaceAll(`localhost:${DEFAULT_PORT}`, req.headers.host));
}

// Read once at startup, so a request path never reaches the file system.
function loadAssets() {
  const dir = new URL('../public/', import.meta.url);
  const assets = new Map();
  for (const name of fs.readdirSync(dir)) {
    const type = TYPES[path.extname(name)];
    if (type) assets.set(`/${name}`, { type: `${type}; charset=utf-8`, body: fs.readFileSync(new URL(name, dir)) });
  }
  assets.set('/', assets.get('/index.html'));
  assets.set('/vendor/markdown-it.js', {
    type: 'text/javascript; charset=utf-8',
    body: fs.readFileSync(new URL('./browser/markdown-it.esm.min.mjs', import.meta.resolve('markdown-it'))),
  });
  return assets;
}

export function createServer(dataDir) {
  const rooms = new Rooms(dataDir);
  const assets = loadAssets();
  return http.createServer(async (req, res) => {
    try {
      if (!isLocal(req)) return sendJson(res, 403, { error: 'Local access only' });
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/mcp') return await handleMcp(rooms, req, res);
      if (url.pathname === '/api/events') return handleEvents(rooms, req, res, url);
      if (/^\/api\/rooms(\/|$)/.test(url.pathname)) return await handleApi(rooms, req, res, url);
      if (url.pathname === '/install.md') return sendGuide(req, res);
      const asset = assets.get(url.pathname);
      if (!asset) return sendJson(res, 404, { error: 'Not found' });
      res.writeHead(200, { ...PAGE_HEADERS, 'content-type': asset.type });
      res.end(asset.body);
    } catch (err) {
      const refused = err instanceof RoomError;
      if (!refused) console.error(err);
      if (!res.headersSent) sendJson(res, refused ? 400 : 500, refused ? { error: err.in(langOf(req)), ...err.details } : { error: err.message });
      else res.end();
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const url = `http://localhost:${port}`;
  createServer(fileURLToPath(new URL('../data', import.meta.url)))
    .on('error', (err) => {
      console.error(err.code === 'EADDRINUSE'
        ? sayLog('portBusy', { port, url })
        : sayLog('startFailed', { reason: err.message }));
      process.exit(1);
    })
    .listen(port, '127.0.0.1', () => console.log(sayLog('started', { url })));
}
