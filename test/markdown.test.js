import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';

// Load the modules exactly as served, so the asset routes are covered too.
let dir, server, base, render;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markdown-'));
  server = createServer(path.join(dir, 'data'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.mkdirSync(path.join(dir, 'vendor'));
  for (const f of ['markdown.js', 'vendor/markdown-it.js']) {
    const res = await fetch(`${base}/${f}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/javascript/);
    fs.writeFileSync(path.join(dir, f), await res.text());
  }
  ({ renderMarkdown: render } = await import(path.join(dir, 'markdown.js')));
});
after(() => { server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true }); });

test('only listed assets are served', async () => {
  for (const p of ['/server.js', '/vendor/', '/..%2fpackage.json', '/data/A.json']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});

test('common markdown renders', () => {
  assert.equal(render('第一行\n第二行'), '<p>第一行<br>\n第二行</p>\n');
  assert.match(render('1. 甲\n   - 乙'), /<ol>[\s\S]*<ul>\s*<li>乙/);
  assert.match(render('```js\na < b\n```'), /<pre><code class="language-js">a &lt; b/);
  assert.match(render('|a|b|\n|-|-|\n|1|2|'), /<div class="table"><table>[\s\S]*<td>1<\/td>[\s\S]*<\/table><\/div>/);
});

test('emphasis works against Chinese text and punctuation', () => {
  for (const [src, html] of [
    ['**注意：**后面', '<strong>注意：</strong>后面'],
    ['前面**“引用”**后面', '前面<strong>“引用”</strong>后面'],
    ['说**重点**，然后**（补充）**结束', '说<strong>重点</strong>，然后<strong>（补充）</strong>结束'],
    ['**`speak` 重试：**返回', '<strong><code>speak</code> 重试：</strong>返回'],
    ['a ** b ** c', 'a ** b ** c'],
    ['2*3*4 和 snake_case_name', '2<em>3</em>4 和 snake_case_name'],
  ]) assert.equal(render(src), `<p>${html}</p>\n`);
});

test('untrusted content stays inert', () => {
  assert.ok(!render('<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>').match(/<(img|script)/));
  assert.ok(!render('![x](https://evil.example/a.png)\n\n![y][r]\n\n[r]: https://evil.example/b.png').includes('<img'));
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//evil.example', '&#106;avascript:alert(1)']) {
    assert.ok(!render(`[x](${url})`).includes('<a'), url);
    assert.ok(!render(`<${url}>`).includes('<a'), url);
  }
  assert.equal(render('[x](https://a.example)'), '<p><a href="https://a.example" target="_blank" rel="noopener noreferrer">x</a></p>\n');
});
