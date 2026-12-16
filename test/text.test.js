import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXT as server, pickLang, say } from '../src/text.js';
import { TEXT as page } from '../public/text.js';

// Keys, and whether each is text, a function or a group: { a: 'string', 'b.c': 'function' }
const shape = (o, prefix = '') => Object.assign({}, ...Object.entries(o).map(([k, v]) => (
  typeof v === 'object' ? shape(v, `${prefix}${k}.`) : { [prefix + k]: typeof v })));

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const sources = (dir) => fs.readdirSync(new URL(dir, root)).filter((f) => /\.(js|html)$/.test(f)).map((f) => dir + f);

test('every language has the same entries', () => {
  for (const dictionary of [server, page]) {
    assert.deepEqual(Object.keys(dictionary), ['en', 'zh']);
    assert.deepEqual(shape(dictionary.zh), shape(dictionary.en));
  }
});

test('no wording lives outside the dictionaries', () => {
  const allowed = /^\/\/|^export const HOST = |\(会议\|meeting\)|>简体中文</;
  for (const file of [...sources('src/'), ...sources('public/')]) {
    if (file.endsWith('/text.js')) continue;
    for (const line of read(file).split('\n')) {
      if (/\p{Script=Han}/u.test(line)) assert.match(line.trim(), allowed, file);
    }
  }
});

test('every key in use exists', () => {
  const used = (text, re) => [...text.matchAll(re)].map((m) => m[1]);
  for (const file of sources('src/')) {
    const keys = used(read(file), /(?:new RoomError\(|say\(lang, |sayLog\()'(\w+)'/g);
    for (const key of keys) assert.ok(Object.hasOwn(server.en, key), `${file}: ${key}`);
  }
  for (const file of sources('public/')) {
    const keys = used(read(file), /\bt\.(\w+)/g).concat(used(read(file), /data-t(?:-label)?="(\w+)"/g));
    for (const key of keys) assert.ok(Object.hasOwn(page.en, key), `${file}: ${key}`);
  }
});

test('the language comes from a locale or an Accept-Language header', () => {
  for (const [value, want] of [['zh', 'zh'], ['zh-CN,zh;q=0.9,en;q=0.8', 'zh'], ['en-US,zh;q=0.5', 'en'], ['*', 'en'], [undefined, 'en']]) {
    assert.equal(pickLang(value), want, value);
  }
  assert.equal(say('en', 'roomExists', { room: 'A' }), 'A meeting named A already exists.');
});
