const path = (...parts) => ['/api/rooms', ...parts.map(encodeURIComponent)].join('/');

async function post(url, body = {}) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('连不上会议室服务，请确认它仍在运行');
  }
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), data);
}

export const createRoom = (id) => post(path(), { id });
export const act = (room, action, body) => post(path(room, action), body);

// The server sends a full snapshot on every change; EventSource reconnects by itself.
let source;
export function watch(room, { onSnapshot, onOffline }) {
  source?.close();
  source = new EventSource(`/api/events?room=${encodeURIComponent(room)}`);
  source.onmessage = (e) => onSnapshot(JSON.parse(e.data));
  source.onerror = onOffline;
}
