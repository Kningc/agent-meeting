import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invitation } from '../public/agents.js';
import { roomTitle, roundLabel, toBlocks, toMarkdown } from '../public/transcript.js';

const at = '2026-01-01T00:00:00.000Z';
const host = (text, extra = {}) => ({ from: '主持人', text, at, ...extra });
const said = (from, text, number, extra = {}) => ({ from, text, at, ...(number && { round: { number, total: 2, ...extra } }) });
const outline = (messages) => toBlocks(messages).map((b) => (b.type === 'round' ? `${b.number}:${b.answers.map((a) => a.from)}` : b.type));

test('answers of one round are grouped, follow-ups keep their place', () => {
  assert.deepEqual(outline([
    host('问题'), host('补充', { followUp: true }),
    said('甲', 'a', 1), said('乙', 'b', 1),
    said('甲', 'c', 2), said('乙', 'd', 2),
  ]), ['question', 'follow-up', '1:甲,乙', '2:甲,乙']);
});

test('rounds with different speakers are not merged', () => {
  assert.deepEqual(outline([host('问题'), said('甲', 'a', 1), said('乙', 'b', 2)]), ['question', '1:甲', '2:乙']);
});

test('records from before rounds were stored are split when a name repeats', () => {
  assert.deepEqual(outline([
    host('问题'), said('甲', 'a'), said('乙', 'b'), said('甲', 'c'), said('乙', 'd'), host('下一题'), said('乙', 'e'),
  ]), ['question', '1:甲,乙', '2:甲,乙', 'question', '1:乙']);
});

test('labels and titles', () => {
  assert.equal(roundLabel({ number: 1, total: 2 }), '第 1/2 轮：独立作答');
  assert.equal(roundLabel({ number: 1, total: 1 }), '独立作答');
  assert.equal(roundLabel({ number: 2 }), '第 2 轮：互相评审');
  assert.equal(roundLabel({ number: 1, total: 1, extra: true }), '补充轮：回应追问');
  assert.equal(roomTitle({ id: '会议-1215-1730', topic: '选型' }), '选型');
  assert.equal(roomTitle({ id: '会议-1215-1730', topic: null }), '会议-1215-1730');
  assert.equal(roomTitle({ id: '缓存方案', topic: '选型' }), '缓存方案');
});

test('export keeps every message and who was asked', () => {
  const md = toMarkdown('缓存方案', [host('问题', { to: ['甲'] }), said('甲', '答案', 1)]);
  assert.equal(md, '# 缓存方案\n\n## 主持人 → 甲\n\n问题\n\n### 第 1/2 轮：独立作答\n\n**甲**\n\n答案\n');
});

test('the invitation names the room, the agent and the setup guide', () => {
  const text = invitation('缓存方案', 'Codex', 'http://localhost:4600');
  for (const part of ['「缓存方案」', '「Codex」', 'http://localhost:4600/install.md']) assert.ok(text.includes(part), part);
});
