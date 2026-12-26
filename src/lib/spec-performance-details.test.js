// 動作環境 (/spec/) の GPU と処理時間の表を、最初は閉じた <details> に入れることを確かめる。
//
//   node --test src/lib/spec-performance-details.test.js
//
// 3 言語のページのソースについて次を見る。
//
//   1. GPU の表 (rows=SPEC.performance の kv-table) は <details> の中にあり、その <details> に open が無い。
//   2. summary の文が言語ごとの文で、開閉のアイコン (ChevronDown / ChevronUp) を持つ。
//   3. 見出しと説明文 (performance_note) は <details> の外 (前) にある。
//   4. 表は 1 つだけで、ほかの表 (Windows・ネットワーク・対応フォーマット) は <details> に入れない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const PAGES = [
  { file: 'spec/index.html', summary: 'GPU ごとの処理時間の目安を見る' },
  { file: 'en/spec/index.html', summary: 'See estimated processing time by GPU' },
  { file: 'zh-tw/spec/index.html', summary: '查看各 GPU 的處理時間參考' },
];

const TABLE = '{% include kv-table.html rows=SPEC.performance';

/** GPU の表を包む <details> の開始タグから </details> までを返す (無ければ null) */
function perfDetails(src) {
  const at = src.indexOf(TABLE);
  if (at < 0) return null;
  const open = src.lastIndexOf('<details', at);
  const close = src.indexOf('</details>', at);
  if (open < 0 || close < 0) return null;
  if (src.lastIndexOf('</details>', at) > open) return null;
  return { start: open, end: close, html: src.slice(open, close) };
}

for (const p of PAGES) {
  const src = readFileSync(join(ROOT, p.file), 'utf8');

  test(`${p.file}: GPU の表は閉じた <details> の中にある`, () => {
    assert.equal(src.split(TABLE).length - 1, 1, 'GPU の表は 1 つだけ');
    const d = perfDetails(src);
    assert.ok(d, 'GPU の表が <details> に入っていない');
    const tag = d.html.slice(0, d.html.indexOf('>') + 1);
    const attrs = tag.replace(/\s[\w-]+="[^"]*"/g, '');
    assert.doesNotMatch(attrs, /\sopen(?=[\s>=])/, '最初から開いている');
  });

  test(`${p.file}: summary の文とアイコン`, () => {
    const d = perfDetails(src);
    assert.ok(d);
    const m = d.html.match(/<summary[^>]*>([\s\S]*?)<\/summary>/);
    assert.ok(m, 'summary が無い');
    assert.ok(m[1].includes(p.summary), `summary の文が「${p.summary}」でない`);
    assert.match(m[1], /name="ChevronDown"[^%]*group-open:hidden/);
    assert.match(m[1], /name="ChevronUp"[^%]*group-open:block/);
    assert.match(d.html.slice(0, d.html.indexOf('>')), /\bgroup\b/, '<details> に group が無い');
  });

  test(`${p.file}: 見出しと説明文は <details> の外にある`, () => {
    const d = perfDetails(src);
    assert.ok(d);
    const note = src.indexOf('{{ SPEC.performance_note }}');
    assert.ok(note >= 0 && note < d.start, '説明文が <details> の前に無い');
    const h2 = src.lastIndexOf('name="Activity"', d.start);
    assert.ok(h2 >= 0 && h2 < note, '見出しが説明文の前に無い');
  });

  test(`${p.file}: ほかの表は <details> に入れない`, () => {
    for (const rows of ['SPEC_WIN', 'SPEC.network', 'SPEC.formats']) {
      const at = src.indexOf(`{% include kv-table.html rows=${rows} `);
      assert.ok(at >= 0, `${rows} の表が無い`);
      assert.ok(src.lastIndexOf('<details', at) <= src.lastIndexOf('</details>', at), `${rows} の表が <details> の中にある`);
    }
  });
}
