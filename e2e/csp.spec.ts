// Content-Security-Policy (meta) の下でページが違反なく動くことの E2E。
//
//   E2E_SKIP_BUILD=1 npx playwright test e2e/csp.spec.ts
//
// 方針の正は `_data/csp.yml` (組むのは `_includes/csp-meta.html`)。ビルドの出力の形は
// `node scripts/i18n/check-site.mjs _site` (checks/csp.mjs) が見るが、Svelte のアイランドが
// 実行時に作る要素 (inline の style・iframe・fetch) はブラウザでしか確かめられないので、
// 各ページを開いて `securitypolicyviolation` が 1 件も出ないことを見る。
// 配信サーバ以外への通信は止める (CSP の判定は通信の前に出るので、最初の要求の違反は止めても拾える)。
// ただし止めた第三者の script (gtag.js・beacon.min.js) が読み込まれた後に送る通信はこの検査の対象外。
// その送り先は公開の直後に本番のトップを通信を止めずに開いて確かめる (notes の「適用後の確かめ」)。
import { test, expect, type Page } from '@playwright/test';

const PAGES = [
  '/',
  '/price/',
  '/spec/',
  '/docs/',
  '/docs/web/',
  '/subscribe/',
  '/contact/',
  '/enterprise/inquiry/',
  '/join/',
  '/mosaic-removal/',
  '/company/about',
  '/company/privacy',
  '/en/',
  '/en/docs/',
  '/zh-tw/',
  '/zh-tw/price/',
  '/404.html',
];

interface Violation {
  directive: string;
  blocked: string;
  sample: string;
}

/** 違反の記録を仕掛け、配信サーバ以外への通信を止める。戻り値は記録を読む関数。 */
async function watchViolations(page: Page, origin: string): Promise<() => Promise<Violation[]>> {
  await page.addInitScript(() => {
    const list: Violation[] = [];
    (window as unknown as { __cspViolations: Violation[] }).__cspViolations = list;
    document.addEventListener('securitypolicyviolation', (e) => {
      list.push({ directive: e.effectiveDirective, blocked: e.blockedURI, sample: e.sample });
    });
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  return () => page.evaluate(() => (window as unknown as { __cspViolations: Violation[] }).__cspViolations);
}

for (const path of PAGES) {
  test(`CSP の違反が無い: ${path}`, async ({ page, baseURL }) => {
    const read = await watchViolations(page, new URL(baseURL!).origin);
    await page.goto(path, { waitUntil: 'load' });
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(await read()).toEqual([]);
  });
}

test('対照: 許していない送り元の画像を足すと違反が記録される (記録の仕掛けが効いている)', async ({ page, baseURL }) => {
  const read = await watchViolations(page, new URL(baseURL!).origin);
  await page.goto('/', { waitUntil: 'load' });
  await page.evaluate(() => {
    const img = document.createElement('img');
    img.src = 'https://not-allowed.example/x.png';
    document.body.append(img);
  });
  await expect.poll(async () => (await read()).map((v) => v.directive)).toContain('img-src');
});
