// The host's side: JSON actions, plus one event stream that drives the page.
import { RoomError } from './rooms.js';
import { HEARTBEAT_MS, langOf, readJson, sendJson } from './http.js';

const MAX_ROUNDS = 5;
const DEFAULT_ROUNDS = 2;

const ACTIONS = {
  ask(rooms, id, body) {
    const text = String(body.text ?? '').trim();
    if (!text) throw new RoomError('emptyText');
    const rounds = Math.min(MAX_ROUNDS, Math.max(1, Math.trunc(Number(body.rounds)) || DEFAULT_ROUNDS));
    rooms.ask(id, text, rounds, {
      to: Array.isArray(body.to) ? body.to.map(String) : [],
      confirmed: body.confirmed === true,
    });
  },
  skip: (rooms, id) => rooms.skip(id),
  resume: (rooms, id) => rooms.resume(id),
  release: (rooms, id, body) => rooms.release(id, String(body.name ?? '')),
  end: (rooms, id) => rooms.end(id),
};

function segments(pathname) {
  try {
    return pathname.split('/').slice(3).map(decodeURIComponent);
  } catch {
    throw new RoomError('badAddress');
  }
}

// GET  /api/rooms            list        GET  /api/rooms/:id          one meeting
// POST /api/rooms            create      POST /api/rooms/:id/:action  see ACTIONS
export async function handleApi(rooms, req, res, url) {
  const [id, action] = segments(url.pathname);
  if (req.method === 'GET') return sendJson(res, 200, id ? rooms.view(id) : rooms.list());
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  const body = await readJson(req);
  if (!id) rooms.create(String(body.id ?? ''), langOf(req));
  else if (Object.hasOwn(ACTIONS, action ?? '')) ACTIONS[action](rooms, id, body);
  else return sendJson(res, 404, { error: 'Unknown action' });
  sendJson(res, 200, { ok: true });
}

// GET /api/events?room=:id — a full snapshot now and after every change. Whole
// snapshots keep the page stateless: a reconnect needs no catching up.
export function handleEvents(rooms, req, res, url) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET only' });
  const id = url.searchParams.get('room');
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' });
  let queued = null;
  const send = () => {
    queued = null;
    const room = rooms.rooms.has(id) ? rooms.view(id) : null;
    res.write(`data: ${JSON.stringify({ rooms: rooms.list(), room })}\n\n`);
  };
  const onChange = () => { queued ??= setImmediate(send); }; // one action can emit several times
  const heartbeat = setInterval(() => res.write(':\n\n'), HEARTBEAT_MS);
  rooms.on('change', onChange);
  res.on('close', () => {
    rooms.off('change', onChange);
    clearInterval(heartbeat);
    clearImmediate(queued);
  });
  send();
}
