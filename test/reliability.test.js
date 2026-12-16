import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Rooms } from '../src/rooms.js';

function setup(t, ...names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reliability-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const rooms = new Rooms(dir);
  rooms.create('A');
  const tokens = Object.fromEntries(names.map((n) => [n, rooms.join('A', n)]));
  const wait = (n, sec = 0.02) => rooms.wait('A', n, tokens[n], sec);
  const speak = (n, turn, text) => rooms.speak('A', n, tokens[n], turn, text);
  const texts = () => rooms.view('A').messages.map((m) => m.text);
  return { dir, rooms, tokens, wait, speak, texts };
}

test('retrying speak never duplicates, in the same round, a later one, or after the end', async (t) => {
  const { dir, rooms, tokens, wait, speak, texts } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 2);
  const { turn } = await wait('甲');
  assert.equal((await wait('甲')).turn, turn, 'stable while the round is open');
  assert.equal(speak('甲', turn, '甲一').duplicate, false);
  assert.equal(speak('甲', turn, '甲一').duplicate, true);

  speak('乙', (await wait('乙')).turn, '乙一'); // moves on to round 2
  assert.equal(speak('甲', turn, '改过的内容').duplicate, true);
  const second = await wait('甲');
  assert.notEqual(second.turn, turn);
  assert.equal(new Rooms(dir).speak('A', '甲', tokens['甲'], turn, '甲一').duplicate, true, 'survives a restart');

  speak('甲', second.turn, '甲二');
  rooms.end('A');
  assert.equal(speak('甲', second.turn, '甲二').duplicate, true);
  assert.deepEqual(texts(), ['问题', '甲一', '乙一', '甲二']);
});

test('an answer for a skipped round is refused, not filed under the next one', async (t) => {
  const { rooms, wait, speak, texts } = setup(t, '甲');
  rooms.ask('A', '问题', 2);
  const old = (await wait('甲')).turn;
  rooms.skip('A');
  await wait('甲');
  assert.throws(() => speak('甲', old, '迟到'), { key: 'wrongTurn' });
  assert.throws(() => speak('甲', 'nope', '乱填'));
  assert.deepEqual(texts(), ['问题']);
});

test('a second conversation cannot take a name that is in use', async (t) => {
  const { rooms, tokens, wait } = setup(t, '甲');
  await wait('甲');
  assert.throws(() => rooms.join('A', '甲'), { key: 'nameTaken' });
  assert.throws(() => rooms.join('A', '甲', 'wrong'));
  assert.equal(rooms.join('A', '甲', tokens['甲']), tokens['甲'], 'the owner may rejoin');
  assert.throws(() => rooms.wait('A', '甲', 'wrong', 1));
  assert.throws(() => rooms.speak('A', '甲', undefined, 'x', 'x'));
  assert.ok(!JSON.stringify(rooms.view('A')).includes(tokens['甲']), 'tokens stay out of the page');
});

test('a lost join reply can be retried', async (t) => {
  const { rooms, tokens, wait } = setup(t, '甲');
  const again = rooms.join('A', '甲');
  assert.throws(() => rooms.wait('A', '甲', tokens['甲'], 1), 'the first token is replaced');
  tokens['甲'] = again;
  assert.equal((await wait('甲')).status, 'timeout');
});

test('the host can hand a name to a new conversation, which gets the history', async (t) => {
  const { rooms, tokens, wait, speak } = setup(t, '甲', '乙');
  rooms.ask('A', '问题', 2);
  speak('甲', (await wait('甲')).turn, '甲一');
  speak('乙', (await wait('乙')).turn, '乙一');
  speak('甲', (await wait('甲')).turn, '甲二');
  const old = wait('甲', 5);
  rooms.release('A', '甲');
  assert.equal((await old).status, 'replaced');
  const oldToken = tokens['甲'];
  tokens['甲'] = rooms.join('A', '甲');
  assert.throws(() => rooms.wait('A', '甲', oldToken, 1));

  speak('乙', (await wait('乙')).turn, '乙二');
  rooms.ask('A', '新题', 1);
  const first = await wait('甲');
  assert.deepEqual(first.messages.map((m) => m.text), ['问题', '甲一', '乙一', '甲二', '乙二', '新题']);
  speak('甲', first.turn, '甲三');
  rooms.skip('A');
  rooms.ask('A', '再问', 1);
  assert.deepEqual((await wait('甲')).messages.map((m) => m.text), ['再问'], 'own messages only once');
  assert.throws(() => rooms.release('A', '没有这人'));
});

test('the replaced conversation is told to stop, not to join again', (t) => {
  const { rooms, tokens } = setup(t, '甲');
  rooms.release('A', '甲');
  const old = tokens['甲'];
  assert.throws(() => rooms.wait('A', '甲', old, 1), { key: 'staleToken' });
  assert.throws(() => rooms.speak('A', '甲', old, 'x', 'x'), { key: 'staleToken' });
  assert.throws(() => rooms.join('A', '甲', old), { key: 'staleToken' });
  assert.ok(rooms.join('A', '甲'));
});

test('a handed-over name still owes the current round', async (t) => {
  const { rooms, tokens, wait, speak, texts } = setup(t, '甲');
  rooms.ask('A', '问题', 1);
  const old = await wait('甲');
  rooms.release('A', '甲');
  assert.equal(rooms.view('A').agents[0].state, 'pending');
  tokens['甲'] = rooms.join('A', '甲');
  speak('甲', (await wait('甲')).turn, '接着答');
  assert.equal(old.status, 'your_turn');
  assert.deepEqual(texts(), ['问题', '接着答']);
});

test('ending wakes every waiting agent', async (t) => {
  const { rooms, wait } = setup(t, '甲', '乙', '丙');
  const waits = ['甲', '乙', '丙'].map((n) => wait(n, 30));
  rooms.end('A');
  for (const r of await Promise.all(waits)) assert.equal(r.status, 'ended');
});

test('messages sent while nobody is waiting arrive on the next wait', async (t) => {
  const { rooms, wait } = setup(t, '甲');
  assert.equal((await wait('甲')).status, 'timeout');
  rooms.ask('A', '问题', 1);
  rooms.ask('A', '追问');
  assert.deepEqual((await wait('甲')).messages.map((m) => m.text), ['问题', '追问']);
});

test('broken room files are set aside and the rest still load', (t) => {
  const { dir, rooms } = setup(t);
  rooms.create('好的');
  const broken = { 半截: '{"id":"半截","mess', 空: '', 缺字段: '{"id":"缺字段"}', 数组: '[]', 空值: 'null' };
  for (const [n, body] of Object.entries(broken)) fs.writeFileSync(path.join(dir, `${n}.json`), body);
  fs.copyFileSync(path.join(dir, '好的.json'), path.join(dir, '好的 copy.json'));

  const warn = t.mock.method(console, 'warn', () => {});
  const next = new Rooms(dir);
  assert.deepEqual([...next.rooms.keys()].sort(), ['A', '好的']);
  assert.equal(warn.mock.callCount(), 6);
  const files = fs.readdirSync(dir);
  for (const [n, body] of Object.entries(broken)) {
    const kept = files.find((f) => f.startsWith(`${n}.json.broken-`));
    assert.equal(fs.readFileSync(path.join(dir, kept), 'utf8'), body, 'content is preserved');
  }
  assert.ok(files.includes('好的 copy.json'), 'a valid copy is ignored, not renamed');
  next.create('半截'); // the name is usable again
});

test('rooms that share a file are refused', { skip: process.platform === 'linux' }, (t) => {
  const { rooms } = setup(t);
  assert.throws(() => rooms.create('a'), { key: 'roomExists' }); // case-insensitive disk
});

test('the host\'s name is reserved, but an agent that already had it keeps it', (t) => {
  const { dir, rooms } = setup(t);
  for (const n of ['主持人', 'Host', 'host']) assert.throws(() => rooms.join('A', n), { key: 'badName' });
  const file = path.join(dir, 'A.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  saved.agents.Host = { read: 0, delivered: 0 };
  fs.writeFileSync(file, JSON.stringify(saved));
  assert.ok(new Rooms(dir).join('A', 'Host'));
});

test('meetings from before languages were stored are Chinese', (t) => {
  const { dir, rooms } = setup(t);
  assert.equal(rooms.get('A').lang, 'en');
  const file = path.join(dir, 'A.json');
  for (const lang of [undefined, 'xx', 'toString']) {
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), lang }));
    assert.equal(new Rooms(dir).view('A').lang, 'zh');
  }
});

test('names that collide with object built-ins are refused', (t) => {
  const { rooms } = setup(t);
  for (const n of ['constructor', '__proto__', 'toString']) assert.throws(() => rooms.join('A', n), { key: 'badName' });
});

test('the page can tell how long ago an agent took its turn', async (t) => {
  const { rooms, wait, speak } = setup(t, '甲');
  const since = () => rooms.view('A').agents[0].since;
  rooms.ask('A', '问题', 2);
  assert.equal(since(), undefined, 'not taken yet');
  const before = Date.now();
  const { turn } = await wait('甲');
  const first = since();
  assert.ok(Date.parse(first) >= before && Date.parse(first) <= Date.now());
  await new Promise((r) => setTimeout(r, 5));
  await wait('甲');
  assert.equal(since(), first, 'waiting again does not reset the clock');
  speak('甲', turn, '答');
  assert.equal(since(), undefined);
  await wait('甲');
  assert.ok(Date.parse(since()) > Date.parse(first), 'each round starts anew');
});

test('a busy port gives a readable message', async (t) => {
  const blocker = http.createServer();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  t.after(() => blocker.close());
  const { port } = blocker.address();
  for (const [locale, want] of [['en_US.UTF-8', `Port ${port} is already in use`], ['zh_CN.UTF-8', `端口 ${port} 已被占用`]]) {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.js', import.meta.url))], { env: { ...process.env, LC_ALL: locale, PORT: port } });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    const code = await new Promise((r) => child.on('close', r));
    assert.equal(code, 1);
    assert.ok(err.includes(want), err);
    assert.ok(!err.includes('at Server'), 'no stack trace');
  }
});
