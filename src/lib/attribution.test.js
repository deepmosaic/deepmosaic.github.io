// 流入元の記録の後始末と GA4 の計測の回帰テスト。
//
//   node --test src/lib/attribution.test.js
//
//   - 以前のサイトが localStorage に保存した流入元の 2 件だけを消し、ほかのキーに触らない。失敗しても例外を出さない。
//   - サイトの JS は流入元を保存せず、リンクの URL にも付けない (実際の画面は e2e/no-attribution.spec.ts)。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { clearStoredAttribution, ga4EventNameFor, ga4FileDownloadParams } from './attribution.js';

const DL = 'https://deepmosaic-r2-proxy.deepmosaic.workers.dev/download/latest/windows';
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Storage の最小の代役 */
function fakeStorage(init) {
  const map = new Map(Object.entries(init));
  return { removeItem: (k) => void map.delete(k), keys: () => [...map.keys()] };
}

// ── clearStoredAttribution ──────────────────────────────────────────────────

test('clearStoredAttribution は流入元の 2 件だけを消し、ほかのキーを残す', () => {
  const storage = fakeStorage({ dm_attr: '{}', dm_attr_first: '{}', dm_attr_other: 'x', theme: 'dark' });
  clearStoredAttribution(() => storage);
  assert.deepEqual(storage.keys(), ['dm_attr_other', 'theme']);
});

test('clearStoredAttribution は記録が無くても、2 回呼んでも何も起こさない', () => {
  const storage = fakeStorage({ theme: 'dark' });
  clearStoredAttribution(() => storage);
  clearStoredAttribution(() => storage);
  assert.deepEqual(storage.keys(), ['theme']);
});

test('clearStoredAttribution は storage を読めない・消せない環境でも例外を出さない', () => {
  assert.doesNotThrow(() =>
    clearStoredAttribution(() => {
      throw new Error('SecurityError');
    })
  );
  const tried = [];
  assert.doesNotThrow(() =>
    clearStoredAttribution(() => ({
      removeItem(k) {
        tried.push(k);
        throw new Error('x');
      },
    }))
  );
  assert.deepEqual(tried, ['dm_attr', 'dm_attr_first'], '1 件目の失敗で 2 件目をあきらめない');
});

// ── 保存・付加をしない ──────────────────────────────────────────────────────

test('サイトの JS は localStorage / sessionStorage に書かず、参照元とキャンペーンのパラメータを読まない', () => {
  const files = readdirSync(SRC, { recursive: true })
    .map(String)
    .filter((f) => /\.(js|svelte)$/.test(f) && !f.endsWith('.test.js'));
  assert.ok(files.length > 10, '対象のファイルが見つからない');
  for (const f of files) {
    const code = readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\.setItem\(|document\.referrer|utm_|futm_|fref/, f);
  }
});

// ── GA4 のイベント ──────────────────────────────────────────────────────────

test('ga4FileDownloadParams は公式パラメータ名で組む', () => {
  const p = ga4FileDownloadParams({
    href: `${DL}?utm_source=x`,
    text: '  無料でダウンロード  ',
    id: 'hero',
    classes: 'btn-primary btn-lg',
  });
  assert.equal(p.file_extension, 'exe', '配布物は exe');
  assert.equal(p.file_name, '/download/latest/windows', 'パス形式 (拡張計測の定義に合わせる)');
  assert.equal(p.link_url, `${DL}?utm_source=x`, 'utm 込みの最終 URL');
  assert.equal(p.link_text, '無料でダウンロード', '前後の空白は落とす');
  assert.equal(p.link_id, 'hero', 'どのボタンか');
});

test('ga4FileDownloadParams は欠けた値でも落ちない', () => {
  const p = ga4FileDownloadParams({ href: 'not a url', text: undefined, id: undefined, classes: undefined });
  assert.equal(p.link_text, '', 'text 無し');
  assert.equal(p.link_id, '', 'id 無し');
  assert.equal(p.file_name, 'not a url', 'パースできなければ href をそのまま');
});

// ── ga4EventNameFor ────────────────────────────────────────────────

test('ga4EventNameFor は -webapp で終わる id を web_app_open にする', () => {
  assert.equal(ga4EventNameFor('hero-webapp'), 'web_app_open');
  assert.equal(ga4EventNameFor('cta-webapp'), 'web_app_open');
});

test('ga4EventNameFor はそれ以外の DL ボタンを file_download のままにする', () => {
  for (const id of ['hero', 'cta', 'header', 'footer', 'price-free', 'webapp-hero', 'hero-webapps', 'hero-WEBAPP']) {
    assert.equal(ga4EventNameFor(id), 'file_download', id);
  }
});

test('ga4EventNameFor は欠けた値・文字列でない値を file_download にする', () => {
  for (const id of [undefined, null, '', 42, {}]) {
    assert.equal(ga4EventNameFor(id), 'file_download', String(id));
  }
  assert.equal(ga4EventNameFor('-webapp'), 'web_app_open', '接頭辞なしでも末尾で判定');
});
