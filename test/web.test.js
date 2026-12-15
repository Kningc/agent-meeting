import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { Rooms } from '../src/rooms.js';

async function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  const server = createServer(dir);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, body) => fetch(base + p, { method: 'POST', body: JSON.stringify(body) });
  return { base, post };
}

async function* snapshots(res) {
  let text = '';
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    text += chunk;
    const parts = text.split('\n\n');
    text = parts.pop();
    for (const p of parts) if (p.startsWith('data: ')) yield JSON.parse(p.slice(6));
  }
}

test('the event stream sends the current state, then every change', async (t) => {
  const { base, post } = await setup(t);
  const events = snapshots(await fetch(`${base}/api/events?room=A`));
  assert.deepEqual((await events.next()).value, { rooms: [], room: null });
  await post('/api/rooms', { id: 'A' });
  const { value } = await events.next();
  assert.equal(value.rooms[0].id, 'A');
  assert.equal(value.room.id, 'A');
});

test('the page and everything it loads are served under a strict policy', async (t) => {
  const { base } = await setup(t);
  const res = await fetch(base);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  const html = await res.text();
  const modules = fs.readdirSync(new URL('../public/', import.meta.url)).map((f) => `/${f}`);
  for (const p of [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]).concat(modules)) {
    assert.equal((await fetch(base + p)).status, 200, p);
  }
});

// Extensions add elements to body; as grid or flex items they squeezed the page.
test('the layout does not hang off body', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/^\s*body\b[^{]*\{([^}]*)\}/gm)].map((m) => m[1]);
  assert.ok(rules.length);
  for (const rule of rules) assert.doesNotMatch(rule, /display:\s*(grid|flex)/);
});

test('the setup guide gives the address it was asked under', async (t) => {
  const { base } = await setup(t);
  const res = await fetch(`${base}/install.md`);
  assert.match(res.headers.get('content-type'), /^text\/markdown/);
  const guide = await res.text();
  assert.ok(guide.includes(`${base}/mcp`));
  assert.ok(!guide.includes('localhost:4517'));
});

// The guide, the bundled project configs and the server must not drift apart.
test('the setup guide matches the bundled client configs', () => {
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const guide = read('INSTALL.md');
  const json = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(json, [JSON.parse(read('.mcp.json')), JSON.parse(read('.agents/mcp_config.json'))]);
  assert.ok(guide.includes(read('.codex/config.toml').trim()));
});

test('bad addresses and unknown actions are client errors', async (t) => {
  const { post } = await setup(t);
  await post('/api/rooms', { id: 'A' });
  assert.equal((await post('/api/rooms/%ff/ask', {})).status, 400);
  assert.equal((await post('/api/rooms/A/toString', {})).status, 404);
});

test('the view says who has answered but not what, and messages record their round', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const rooms = new Rooms(dir);
  rooms.create('A');
  const tokens = { 甲: rooms.join('A', '甲'), 乙: rooms.join('A', '乙') };
  const answer = async (n, text) => rooms.speak('A', n, tokens[n], (await rooms.wait('A', n, tokens[n], 1)).turn, text);
  rooms.ask('A', '问题', 1);
  await answer('甲', '秘密');
  assert.deepEqual(rooms.view('A').round.answered, ['甲']);
  assert.ok(!JSON.stringify(rooms.view('A')).includes('秘密'));
  rooms.ask('A', '追问');
  await answer('乙', '答');
  const { messages } = rooms.view('A');
  assert.equal(messages[0].followUp, undefined);
  assert.equal(messages[1].followUp, true);
  assert.deepEqual(messages[2].round, { number: 1, total: 1 });
  await answer('甲', '补充');
  assert.equal(rooms.view('A').messages.at(-1).round.extra, true);
});

test('taking a turn at once is announced, so the page can show it', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const rooms = new Rooms(dir);
  rooms.create('A');
  const token = rooms.join('A', '甲');
  rooms.ask('A', '问题', 1);
  let state;
  rooms.on('change', () => { [{ state }] = rooms.view('A').agents; });
  await rooms.wait('A', '甲', token, 1);
  assert.equal(state, 'thinking');
});
