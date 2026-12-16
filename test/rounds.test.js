import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Rooms } from '../src/rooms.js';
import { createServer } from '../src/server.js';

function setup(t, ...names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rounds-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const rooms = new Rooms(dir);
  rooms.create('A');
  // Keep each agent's token and current turn, as a real agent would.
  const tokens = Object.fromEntries(names.map((n) => [n, rooms.join('A', n)]));
  const turns = {};
  const speak = (n, text) => rooms.speak('A', n, tokens[n], turns[n], text);
  const take = async (n) => {
    const r = await rooms.wait('A', n, tokens[n], 0.02);
    turns[n] = r.turn ?? turns[n];
    return r.status === 'your_turn' ? r.messages.map((m) => m.text) : r.status;
  };
  const answer = async (n, text = `${n}答`) => { await take(n); speak(n, text); };
  const targets = () => rooms.get('A').round?.expected;
  return { dir, rooms, speak, take, answer, targets, view: () => rooms.view('A') };
}

test('a follow-up in the last round opens an extra round only for agents who missed it', async (t) => {
  const { rooms, speak, take, answer, targets, view } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 1);
  await take('甲');
  rooms.ask('A', '追问');
  assert.deepEqual(await take('乙'), ['问题', '追问']);
  speak('甲', '甲答');
  speak('乙', '乙答');

  assert.deepEqual(targets(), ['甲']);
  assert.equal(view().round.extra, true);
  assert.equal(await take('乙'), 'timeout');
  assert.deepEqual(await take('甲'), ['追问', '乙答']);
  speak('甲', '补充');
  assert.equal(view().round, null);
  assert.deepEqual(view().missed, []);
});

test('no extra round when every follow-up was delivered', async (t) => {
  const { rooms, speak, take, answer, view } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 2);
  await take('甲');
  rooms.ask('A', '追问');
  speak('甲', '甲答');
  await answer('乙');
  assert.deepEqual(await take('甲'), ['追问', '乙答']);
  await answer('甲'); await answer('乙');
  assert.equal(view().round, null);
});

test('a follow-up during the extra round gets its own extra round', async (t) => {
  const { rooms, speak, take, view } = setup(t, '甲');
  rooms.ask('A', '问题', 1);
  for (const text of ['追问一', '追问二']) {
    await take('甲');
    rooms.ask('A', text);
    speak('甲', '答');
    assert.deepEqual(await take('甲'), [text]);
  }
  speak('甲', '答');
  assert.equal(view().round, null);
});

test('skip reports missed follow-ups instead of continuing; the host decides', async (t) => {
  const { dir, rooms, speak, take, targets, view } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 1);
  await take('甲');
  rooms.ask('A', '追问');
  speak('甲', '答');
  await take('乙');
  rooms.skip('A');
  assert.equal(view().round, null);
  assert.deepEqual(view().missed, ['甲']);
  assert.deepEqual(new Rooms(dir).view('A').missed, ['甲'], 'survives a restart');

  rooms.resume('A');
  assert.deepEqual(targets(), ['甲']);
  assert.deepEqual(view().missed, []);
  rooms.skip('A'); // the same follow-up is not offered twice
  assert.equal(view().round, null);
  assert.deepEqual(view().missed, []);
  assert.throws(() => rooms.resume('A'));
});

test('skipping without a follow-up reports nothing, even for silent agents', (t) => {
  const { rooms, view } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 1);
  rooms.skip('A');
  assert.deepEqual(view().missed, []);
});

test('ending publishes answers and never continues', async (t) => {
  const { rooms, speak, take, view } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 1);
  await take('甲');
  rooms.ask('A', '追问');
  speak('甲', '甲答');
  rooms.end('A');
  assert.equal(view().round, null);
  assert.deepEqual(view().missed, []);
  assert.equal(view().messages.at(-1).text, '甲答');
  assert.throws(() => rooms.resume('A'));
});

test('a new topic replaces the missed notice and still delivers the follow-up', async (t) => {
  const { rooms, speak, take, view } = setup(t, '甲');
  rooms.ask('A', '问题', 1);
  await take('甲');
  rooms.ask('A', '追问');
  rooms.skip('A');
  rooms.ask('A', '新题', 1);
  assert.deepEqual(view().missed, []);
  assert.deepEqual((await take('甲')).slice(-2), ['追问', '新题']);
});

test('mentions need an exact, delimited name', (t) => {
  for (const [text, want] of [
    ['@Claude 展开', ['Claude']],
    ['请@Claude，说说', ['Claude']],
    ['（@Claude）', ['Claude']],
    ['@Claude2 展开', ['Claude2']],
    ['@Claude @Codex 比较', ['Codex', 'Claude']],
    ['问 @Claude.', ['Claude']],
    ['发到 me@Claude 或 a.b@Codex.com', ['Codex', 'Claude', 'Claude2']],
    ['装 `@Claude` 和 @types/node', ['Codex', 'Claude', 'Claude2']],
    ['```\n@Claude \n```\n看代码', ['Codex', 'Claude', 'Claude2']],
    ['反引号 ` 没闭合 @Claude 说说', ['Claude']],
    ['```\n@Codex \n```\n@Claude 看代码', ['Claude']],
    ['~~~\n@Codex \n~~~\n@Claude 看代码', ['Claude']],
    ['```\n@Claude \n没有闭合', ['Codex', 'Claude', 'Claude2']],
  ]) {
    const { rooms, targets } = setup(t, 'Codex', 'Claude', 'Claude2');
    rooms.ask('A', text);
    assert.deepEqual(targets(), want, text);
  }
});

test('an unknown mention needs confirmation and sends nothing until then', (t) => {
  for (const text of ['@Cluade 说说', '@Claude你怎么看']) {
    const { rooms, targets, view } = setup(t, 'Codex', 'Claude');
    assert.throws(() => rooms.ask('A', text), (e) => e.details.unknown.length === 1 && /发给所有人/.test(e.in('zh')) && /goes to everyone/.test(e.in('en')));
    assert.equal(view().messages.length, 0);
    rooms.ask('A', text, 2, { confirmed: true });
    assert.deepEqual(targets(), ['Codex', 'Claude']);
  }
  const { rooms, targets } = setup(t, 'Codex', 'Claude');
  assert.throws(() => rooms.ask('A', '@Claude @Nobody 说说'), /goes to Claude only/);
  rooms.ask('A', '@Claude @Nobody 说说', 2, { confirmed: true });
  assert.deepEqual(targets(), ['Claude']);
});

test('the picker targets one agent; mid-discussion targeting is refused', (t) => {
  const { rooms, targets, view } = setup(t, 'Codex', 'Claude');
  assert.throws(() => rooms.ask('A', '说说', 2, { to: ['Nobody'] }));
  rooms.ask('A', '说说', 2, { to: ['Claude'] });
  assert.deepEqual(targets(), ['Claude']);
  assert.equal(view().round.total, 1);
  assert.deepEqual(view().messages[0].to, ['Claude']);
  assert.throws(() => rooms.ask('A', '追问', 2, { to: ['Codex'] }), { key: 'targetMidway' });
  rooms.ask('A', '@Nobody 追问'); // plain text mid-discussion: no mention handling
  assert.equal(view().messages.length, 2);
});

test('the HTTP API exposes confirmation, picker and resume', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rounds-'));
  const server = createServer(dir);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (p, body) => {
    const res = await fetch(base + p, { method: 'POST', headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, text: await res.text() };
  };
  await post('/api/rooms', { id: 'A' });
  await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'join', arguments: { room: 'A', name: 'Claude' } } });
  const refused = await post('/api/rooms/A/ask', { text: '@Nobody 说说' });
  assert.equal(refused.status, 400);
  assert.deepEqual(JSON.parse(refused.text).unknown, ['Nobody']);
  assert.equal((await post('/api/rooms/A/ask', { text: '说说', to: ['Claude'] })).status, 200);
  assert.equal((await post('/api/rooms/A/resume', {})).status, 400);
});
