// Enterprise の料金カード (アカウント単価と維持管理費用の注記) と導入の相談のビルド出力の E2E。
//
// ## 何を守るのか
//
// - `/price/`・トップの PRICING 節・英中の `/price/` の ENTERPRISE カードが、アカウント単価 (金額・単位・税) と、その直下の
//   維持管理費用の注記を出すこと (`_data/plans.yml` の `price_display` / `price_unit` / `price_incl_display` / `price_note` と
//   `note_title` / `note`)。お見積りの表示 (`quote_label` / `quote_note`) と summary がカードに出ないこと。導入相談の CTA が 1 本あること
//   (`.github/workflows/jekyll.yml` の grep と同じ固定を、カード単位・3 言語で見る)。
// - Pro は public: false: 料金カードに PRO の見出しが無く、HOBBY が featured のカード。`/subscribe/` に Pro が無い。
// - トップの「組織で使う（Enterprise）」カードにも導入の相談の 1 文があること (API 等は書かない)。
// - 導入相談ページのリード文に「御社のシステム・サービスへの導入のご相談」があること (「自社」ではない)。
//
// 文言そのものの細かい検査は `src/lib/site-copy-pricing-cards.test.js` と `src/lib/site-copy-enterprise-integration.test.js` が見る。
// ここは Liquid → HTML の継ぎ目だけを確かめる。
import { test, expect, type Locator, type Page } from '@playwright/test';

const INQUIRY_HREF = '/enterprise/inquiry/';

type CardText = {
  prefix: string;
  price: string;
  unit: string;
  priceNote: string;
  noteTitle: string;
  note: string;
  cta: string;
  forbidden: Array<string | RegExp>;
};

const CARD_TEXT: Record<'ja' | 'en' | 'zh-tw', CardText> = {
  ja: {
    prefix: '',
    price: '¥8,000',
    unit: '/ アカウント・月（税別・税込 ¥8,800）',
    priceNote: '+ 維持管理費用 / 月',
    noteTitle: 'API 利用・システム組み込み',
    note: 'API 経由でのご利用や、御社のシステム・サービスへの組み込みをご希望の場合も、こちらからご相談ください。',
    cta: '導入について相談する',
    forbidden: [
      'お見積り',
      'ご利用規模・運用形態に応じて個別にご案内します',
      'メーカー・ポストプロダクション向け',
    ],
  },
  en: {
    prefix: '/en',
    price: '¥8,000',
    unit: '/ account / month (excl. tax, ¥8,800 incl. tax)',
    priceNote: '+ maintenance fee / month',
    noteTitle: 'API use and system integration',
    note: "If you would like to use it via an API or integrate it into your company's systems and services, please contact us here as well.",
    cta: 'Talk to us about getting started',
    forbidden: ['Custom quote', 'For production companies'],
  },
  'zh-tw': {
    prefix: '/zh-tw',
    price: '8,000 日圓',
    unit: '/ 帳號 / 月（未稅，含稅 8,800 日圓）',
    priceNote: '+ 維護管理費用 / 月',
    noteTitle: 'API 使用與系統整合',
    note: '若希望透過 API 使用，或整合至貴公司的系統與服務，也請由此洽詢。',
    cta: '洽詢導入事宜',
    forbidden: ['個別報價', '¥', '適合製作公司與後製公司'],
  },
};

/** 料金カードのうち見出しが name のもの。 */
function pricingCard(page: Page, name: RegExp): Locator {
  return page.locator('.plan-card, .plan-card-featured').filter({ has: page.locator('h3', { hasText: name }) });
}

async function expectEnterprisePriceCard(page: Page, t: CardText): Promise<void> {
  const card = pricingCard(page, /^ENTERPRISE$/);
  await expect(card).toHaveCount(1);
  for (const text of [t.price, t.unit, t.priceNote, t.noteTitle, t.note]) {
    await expect(card).toContainText(text);
  }
  for (const text of t.forbidden) {
    await expect(card).not.toContainText(text);
  }
  const cta = card.locator(`a[href$="${INQUIRY_HREF}"]`);
  await expect(cta).toHaveCount(1);
  await expect(cta).toHaveAttribute('href', `${t.prefix}${INQUIRY_HREF}`);
  await expect(cta).toHaveText(t.cta);
}

async function expectProHiddenAndHobbyFeatured(page: Page): Promise<void> {
  await expect(pricingCard(page, /^PRO$/)).toHaveCount(0);
  await expect(page.locator('.plan-card-featured').filter({ has: page.locator('h3', { hasText: /^HOBBY$/ }) })).toHaveCount(1);
}

const PRICING_PAGES: Array<[string, CardText]> = [
  ['/price/', CARD_TEXT.ja],
  ['/', CARD_TEXT.ja],
  ['/en/price/', CARD_TEXT.en],
  ['/zh-tw/price/', CARD_TEXT['zh-tw']],
];

for (const [path, t] of PRICING_PAGES) {
  test(`${path} の ENTERPRISE 料金カードはアカウント単価と維持管理費用の注記を出し、相談の CTA がある`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expectEnterprisePriceCard(page, t);
  });

  test(`${path} の料金カードに PRO が無く、HOBBY が featured`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expectProHiddenAndHobbyFeatured(page);
  });
}

for (const path of ['/subscribe/', '/en/subscribe/', '/zh-tw/subscribe/']) {
  test(`${path} に Pro の申し込みが無く、HOBBY のボタンは主ボタン`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#plan-pro')).toHaveCount(0);
    await expect(page.locator('a[href*="checkout=pro"]')).toHaveCount(0);
    await expect(page.locator('#plan-light a[href*="checkout=light"]')).toHaveClass(/btn-primary/);
  });
}

test('トップの「組織で使う（Enterprise）」カードに導入の相談の 1 文と相談リンクがある', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const card = page.locator('.card').filter({ has: page.locator('h3', { hasText: '組織で使う（Enterprise）' }) });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('御社のシステム・サービスへの導入（組み込み）もご相談ください');
  await expect(card).toContainText('別途お見積り');
  await expect(card.locator(`a[href="${INQUIRY_HREF}"]`)).toHaveCount(1);
});

test('導入相談ページのリード文に御社のシステム・サービスへの導入のご相談がある', async ({ page }) => {
  await page.goto(INQUIRY_HREF, { waitUntil: 'domcontentloaded' });
  const lead = page.locator('h1 + p');
  await expect(lead).toContainText('御社のシステム・サービスへの導入のご相談');
  await expect(lead).not.toContainText('自社');
});
