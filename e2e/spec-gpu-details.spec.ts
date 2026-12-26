// 動作環境 (/spec/) の GPU と処理時間の表の開閉の E2E。
//
// - 開いた直後は表の行が見えない (<details> に open が無い)。見出しと説明文は見える
// - summary を押すと表の行 (kv-row) が全部見え、もう一度押すと閉じる
// - キーボード (Tab でフォーカス → Enter / Space) でも開閉できる
// - JavaScript を切っても同じに開閉できる
//
// 対象は 3 言語の /spec/。幅 1280。
import { test, expect, type Page } from '@playwright/test';

const PAGES = [
  { path: '/spec/', summary: 'GPU ごとの処理時間の目安を見る' },
  { path: '/en/spec/', summary: 'See estimated processing time by GPU' },
  { path: '/zh-tw/spec/', summary: '查看各 GPU 的處理時間參考' },
];

test.use({ viewport: { width: 1280, height: 800 } });

function gpuDetails(page: Page, summary: string) {
  const details = page.locator('details', { has: page.locator('summary', { hasText: summary }) });
  return { details, summary: details.locator('summary'), rows: details.locator('.kv-row') };
}

for (const p of PAGES) {
  test(`${p.path}: 最初は閉じていて、押すと表の行が全部見える`, async ({ page }) => {
    await page.goto(p.path, { waitUntil: 'load' });
    const g = gpuDetails(page, p.summary);
    await expect(g.details).toHaveCount(1);
    await expect(g.details).not.toHaveAttribute('open', /.*/);
    const count = await g.rows.count();
    expect(count, '表の行は HTML に在る').toBeGreaterThan(0);
    await expect(g.rows.first()).toBeHidden();
    await expect(g.summary).toBeVisible();

    await g.summary.click();
    await expect(g.details).toHaveAttribute('open', '');
    for (let i = 0; i < count; i++) await expect(g.rows.nth(i)).toBeVisible();

    await g.summary.click();
    await expect(g.rows.first()).toBeHidden();
  });

  test(`${p.path}: キーボードで開閉できる`, async ({ page }) => {
    await page.goto(p.path, { waitUntil: 'load' });
    const g = gpuDetails(page, p.summary);
    // Tab だけで summary に届く (タブ順に入っている) ことを確かめる
    const isSummaryFocused = () =>
      g.summary.evaluate((el) => el === document.activeElement);
    let reached = false;
    for (let i = 0; i < 200 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await isSummaryFocused();
    }
    expect(reached, 'Tab で summary に届く').toBe(true);
    await expect(g.summary).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(g.rows.first()).toBeVisible();
    await page.keyboard.press('Space');
    await expect(g.rows.first()).toBeHidden();
  });
}

test.describe('JavaScript なし', () => {
  test.use({ javaScriptEnabled: false });
  for (const p of PAGES) {
    test(`${p.path}: JavaScript を切っても開閉できる`, async ({ page }) => {
      await page.goto(p.path, { waitUntil: 'load' });
      const g = gpuDetails(page, p.summary);
      await expect(g.rows.first()).toBeHidden();
      await g.summary.click();
      await expect(g.rows.last()).toBeVisible();
    });
  }
});
