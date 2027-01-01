// 流入元 (utm_*・外部の参照元) を保存せず、リンクの URL にも付けないことの E2E。
//
//   E2E_PORT=4516 E2E_SKIP_BUILD=1 npx playwright test e2e/no-attribution.spec.ts
//
// - (a) 流入元つきの URL で開いても、リンクの href は HTML に書かれたまま (読み込み時・クリックの後)。localStorage に 2 件が無い。
// - (b) 先に保存されていた 2 件は、どのページ (計測なしの /join/・404 を含む) を開いても消え、ほかのキーは残る。
// - (c) localStorage を読めない環境でも、画面は動く。
// - (d) GA4 のイベントの link_url に流入元が入らない。
import { test, expect, type Page } from '@playwright/test';

const QUERY = '?utm_source=e2e-src&utm_medium=e2e-med&utm_campaign=e2e-camp&ref=e2e-ref';
const REFERER = 'https://search.example.com/';
const LEAK = /[?&](?:utm_[a-z]+|futm_source|fref|ref|lp|dm)=|e2e-(?:src|med|camp|ref)|search\.example\.com/;

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  // サイトの外へは出ない
  await page.route((u) => u.origin !== origin, (r) => r.abort());
});

const storedKeys = (page: Page) =>
  page.evaluate(() => [localStorage.getItem('dm_attr'), localStorage.getItem('dm_attr_first'), sessionStorage.getItem('dm_attr')]);

/** リンクを押し (遷移はさせない)、押した後の href を返す */
const clickAndRead = (page: Page, dl: string) =>
  page.locator(`a[data-dl="${dl}"]`).first().evaluate((a) => {
    window.addEventListener('click', (e) => e.preventDefault());
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return (a as HTMLAnchorElement).href;
  });

for (const path of ['/', '/en/', '/zh-tw/', '/price/', '/subscribe/']) {
  test(`(a) ${path}: 流入元つきで開いても、リンクに付けず、保存しない`, async ({ page }) => {
    await page.goto(path + QUERY, { referer: REFERER });
    expect(await page.evaluate(() => document.referrer)).toBe(REFERER);
    // ドロワーが描かれるまで待つ (main.js の初期化の後)
    await expect(page.locator('a[data-dl="mobile"]')).toHaveCount(1);
    const hrefs = await page.locator('a[data-dl]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs.length).toBeGreaterThan(1);
    for (const h of hrefs) expect(h).not.toMatch(LEAK);
    expect(await storedKeys(page)).toEqual([null, null, null]);
  });
}

test('(a)(d) トップの Web 版への 2 本は押した後も付かず、GA4 の link_url にも入らない', async ({ page }) => {
  await page.goto('/' + QUERY, { referer: REFERER });
  await expect(page.locator('a[data-dl="mobile"]')).toHaveCount(1);
  for (const dl of ['hero-webapp', 'cta-webapp']) {
    expect(await clickAndRead(page, dl)).toBe('https://app.deepmosaic.co.jp/');
  }
  const events = await page.evaluate(() =>
    (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer
      .map((a) => Array.from(a))
      .filter((a) => a[0] === 'event')
      .map((a) => [a[1], (a[2] as { link_id: string }).link_id, (a[2] as { link_url: string }).link_url]),
  );
  expect(events).toEqual([
    ['web_app_open', 'hero-webapp', 'https://app.deepmosaic.co.jp/'],
    ['web_app_open', 'cta-webapp', 'https://app.deepmosaic.co.jp/'],
  ]);
  expect(await storedKeys(page)).toEqual([null, null, null]);
});

for (const path of ['/', '/company/cookie', '/docs/', '/join/', '/404.html']) {
  test(`(b) ${path}: 保存済みの 2 件は開いた時に消え、ほかのキーは残る`, async ({ page }) => {
    await page.goto('/robots.txt');
    await page.evaluate(() => {
      const exp = Date.now() + 86_400_000;
      localStorage.setItem('dm_attr', JSON.stringify({ v: 2, exp, a: { s: 'x', m: null, c: null, r: null } }));
      localStorage.setItem('dm_attr_first', JSON.stringify({ v: 1, exp, f: { s: 'x', r: null, lp: '/' } }));
      localStorage.setItem('keep_me', '1');
    });
    await page.goto(path);
    await expect.poll(() => storedKeys(page)).toEqual([null, null, null]);
    expect(await page.evaluate(() => localStorage.getItem('keep_me'))).toBe('1');
  });
}

test('(c) localStorage を読めない環境でも、初期化が最後まで進む', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('a[data-dl="mobile"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
