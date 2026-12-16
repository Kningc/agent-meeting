import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createServer } from '../src/server.js';
import { Rooms } from '../src/rooms.js';

async function setup(t, lang = 'zh') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeting-'));
  const server = createServer(dir);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }); });
  const api = async (p, body) => {
    const res = await fetch(`${base}/api/rooms${p}`, body && { method: 'POST', headers: { 'accept-language': lang }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const agent = async (name) => {
    const client = new Client({ name, version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
    t.after(() => client.close());
    let token, turn; // picked up from the replies, as a real agent does
    const call = async (tool, args = {}, options) => {
      const r = await client.callTool({ name: tool, arguments: { room: 'A', name, token, turn, ...args } }, undefined, options);
      const { text } = r.content[0];
      token = text.match(/token(?:：|: )(\w+)/)?.[1] ?? token;
      turn = text.match(/turn (?:填|set to) (\w+)/)?.[1] ?? turn;
      return { text, isError: Boolean(r.isError) };
    };
    await call('join');
    return call;
  };
  await api('', { id: 'A' });
  return { dir, base, api, agent };
}

test('waiting agents wake, round 1 is blind, round 2 shows the other answers', async (t) => {
  const { api, agent } = await setup(t);
  const [a, b] = [await agent('Codex'), await agent('Claude')];
  const waits = [a('wait_for_turn', { max_wait: 30 }), b('wait_for_turn', { max_wait: 30 })];
  await api('/A/ask', { text: '用什么架构？', rounds: 2 });
  for (const w of await Promise.all(waits)) assert.match(w.text, /第 1\/2 轮[\s\S]*用什么架构/);

  await a('speak', { text: '单体' });
  assert.ok(!JSON.stringify((await api('/A')).data).includes('单体'), 'hidden until all answer');
  assert.match((await b('wait_for_turn', { max_wait: 1 })).text, /第 1\/2/);
  await b('speak', { text: '微服务' });

  const second = await a('wait_for_turn', { max_wait: 5 });
  assert.match(second.text, /第 2\/2 轮[\s\S]*Agent Claude】\n微服务/);
  assert.ok(!second.text.includes('用什么架构'), 'only unread messages are sent');
  await b('wait_for_turn', { max_wait: 5 });
  await a('speak', { text: '同意' });
  await b('speak', { text: '保留' });
  assert.equal((await api('/A')).data.round, null);

  const last = a('wait_for_turn', { max_wait: 30 });
  await api('/A/end', {});
  assert.match((await last).text, /会议已结束/);
});

test('an English meeting is English from join to end', async (t) => {
  const { api, agent } = await setup(t, 'en');
  const [a, b] = [await agent('Codex'), await agent('Claude')];
  const seen = [];
  const call = async (who, ...args) => { const r = await who(...args); seen.push(r.text); return r; };
  await call(a, 'join', { token: undefined });
  await call(a, 'wait_for_turn', { max_wait: 1 });
  assert.equal(seen.at(-1), 'No new messages after 1 s. Call wait_for_turn again to stay in the meeting.');
  await api('/A/ask', { text: 'Which cache?', rounds: 2 });
  await call(a, 'wait_for_turn');
  assert.match(seen.at(-1), /round 1 of 2\)\. Answer independently[\s\S]*\[Host\]\nWhich cache\?/);
  await b('wait_for_turn');
  await call(a, 'speak', { text: 'Redis' });
  await call(a, 'speak', { text: 'Redis' });
  await call(b, 'speak', { text: 'None', turn: 'wrong' });
  await call(b, 'speak', { text: 'None' });
  await call(a, 'wait_for_turn');
  assert.match(seen.at(-1), /round 2 of 2\)\. Review[\s\S]*\[Agent Claude\]\nNone/);
  await api('/A/end', {});
  await call(a, 'wait_for_turn');
  assert.match(seen.at(-1), /^The meeting has ended/);
  for (const text of seen) assert.doesNotMatch(text, /[\p{Script=Han}，。：]/u);
  assert.equal((await api('/A/ask', { text: 'x' })).data.error, 'The meeting has ended.');
});

test('max_wait is honoured per call and bounded', async (t) => {
  const { agent } = await setup(t);
  const a = await agent('Codex');
  const start = Date.now();
  assert.match((await a('wait_for_turn', { max_wait: 1 })).text, /等待了 1 秒，暂无新消息/);
  assert.ok(Date.now() - start >= 950 && Date.now() - start < 3000);
  assert.ok((await a('wait_for_turn', { max_wait: 99999 })).isError);
});

test('an interrupted wait is released and its message is delivered again', async (t) => {
  const { api, agent } = await setup(t);
  const a = await agent('Codex');
  const abort = new AbortController();
  const pending = a('wait_for_turn', { max_wait: 30 }, { signal: abort.signal });
  const state = async () => (await api('/A')).data.agents[0].state;
  const until = async (want) => {
    for (let i = 0; i < 50 && (await state()) !== want; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(await state(), want);
  };
  await until('waiting');
  abort.abort();
  await assert.rejects(pending);
  await api('/A/ask', { text: '问题一', rounds: 1 });
  assert.match((await a('wait_for_turn')).text, /问题一/);
  assert.match((await a('wait_for_turn')).text, /问题一/);
});

test('mentions target one agent; skip moves on; late answers are refused', async (t) => {
  const { api, agent } = await setup(t);
  const [a, b] = [await agent('Codex'), await agent('Claude')];
  await api('/A/ask', { text: '@Claude 展开说说' });
  assert.match((await a('wait_for_turn', { max_wait: 1 })).text, /暂无新消息/);
  assert.match((await b('wait_for_turn')).text, /第 1\/1 轮/);
  await b('speak', { text: '好' });

  await api('/A/ask', { text: '下一题', rounds: 2 });
  await a('wait_for_turn'); await b('wait_for_turn');
  await a('speak', { text: '答' });
  await api('/A/skip', {});
  assert.ok((await b('speak', { text: '迟到' })).isError);
  assert.match((await b('wait_for_turn')).text, /第 2\/2 轮[\s\S]*答/);
});

test('rooms survive a restart', async (t) => {
  const { dir, api, agent } = await setup(t);
  await agent('Codex');
  await api('/A/ask', { text: '还在吗' });
  const { token } = JSON.parse(fs.readFileSync(path.join(dir, 'A.json'), 'utf8')).agents.Codex;
  const result = await new Rooms(dir).wait('A', 'Codex', token, 1);
  assert.equal(result.messages[0].text, '还在吗');
});

test('other sites cannot reach the service', async (t) => {
  const { base } = await setup(t);
  const cross = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{"id":"x"}' });
  assert.equal(cross.status, 403);
  const status = await new Promise((resolve) => {
    http.get(`${base}/api/rooms`, { headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); });
  });
  assert.equal(status, 403);
});

test('a retried speak and a second conversation are handled over MCP', async (t) => {
  const { api, agent } = await setup(t);
  const a = await agent('Codex');
  await api('/A/ask', { text: '问题', rounds: 2 });
  await a('wait_for_turn');
  assert.match((await a('speak', { text: '答' })).text, /^已提交/);
  const retry = await a('speak', { text: '答' });
  assert.ok(!retry.isError);
  assert.match(retry.text, /此前已提交成功/);
  assert.equal((await api('/A')).data.messages.filter((m) => m.text === '答').length, 1);

  const b = await agent('Codex'); // its join is refused
  assert.ok((await b('wait_for_turn', { max_wait: 1 })).isError);
  const old = a('wait_for_turn', { max_wait: 1 });
  assert.match((await old).text, /第 2\/2 轮/);
  assert.equal((await api('/A/release', { name: 'Codex' })).status, 200);
  assert.match((await b('join')).text, /token：/);
  assert.match((await b('wait_for_turn')).text, /问题[\s\S]*Agent Codex】\n答/);
  assert.ok((await a('speak', { text: '旧对话' })).isError);
});

test('clients with an outdated tool list are told how to recover', async (t) => {
  const { api, agent } = await setup(t);
  const a = await agent('Codex');
  const noToken = await a('wait_for_turn', { token: undefined, max_wait: 1 });
  assert.ok(noToken.isError);
  assert.match(noToken.text, /缺少 token[\s\S]*新建对话/);
  await api('/A/ask', { text: '问题', rounds: 1 });
  await a('wait_for_turn');
  assert.match((await a('speak', { token: undefined, text: '答' })).text, /缺少 token/);
  assert.match((await a('speak', { turn: undefined, text: '答' })).text, /缺少 turn/);
  assert.match((await a('speak', { text: '答' })).text, /^已提交/);
  await api('/A/end', {});
  assert.match((await a('wait_for_turn', { token: undefined })).text, /会议已结束/);
});
