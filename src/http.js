// Small HTTP helpers shared by the MCP and web endpoints.
import { RoomError } from './rooms.js';

// Long-lived responses send something this often, so no side drops them as idle.
export const HEARTBEAT_MS = 20_000;

export async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 1_000_000) throw new RoomError('请求过大');
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    throw new RoomError('请求不是有效的 JSON');
  }
}

export function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

// Loopback-only, and reject other sites' pages (CSRF / DNS rebinding).
export function isLocal(req) {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
  if (!local.test(req.headers.host ?? '')) return false;
  const { origin } = req.headers;
  return !origin || origin === `http://${req.headers.host}`;
}
