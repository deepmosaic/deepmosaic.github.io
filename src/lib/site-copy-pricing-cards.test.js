// 料金カードの仕様テスト。
//
//   node --test src/lib/site-copy-pricing-cards.test.js
//
//   - Pro はカードに出さない。tier は `public: false` で残し (込み時間の突き合わせ・英中の欄のため)、金額の欄を持たない。
//   - HOBBY (tier の id は `light`) は 1 アカウントあたり 1 本まで (`max_contracts: 1`)。主ボタンの配色の featured は HOBBY だけ。
//   - Enterprise のカードはアカウント単価 (金額・単位・税) と、その直下の維持管理費用の注記 (`price_note`) を出す。summary は出さない。
//   - API の語は料金カードの囲み (`note_title` / `note`) だけに許す (ほかの検査は site-copy-enterprise-integration.test.js)。
//
// ビルド出力の検査は `e2e/enterprise-integration.spec.ts`。ここは plans.yml・l10n・include・CI のソースだけを読む。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { loadSpecs, loadTiers, PLANS_YML } from './plans-yml.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

const PRICE_UNIT = '/ アカウント・月'
const PRICE_NOTE = '+ 維持管理費用 / 月'
const NOTE_TITLE = 'API 利用・システム組み込み'
const NOTE = 'API 経由でのご利用や、御社のシステム・サービスへの組み込みをご希望の場合も、こちらからご相談ください。'
const ENTERPRISE_SPECS = [
	{ label: '込み時間', value: 'アカウント数 × 20 時間をプール共有' },
	{ label: '請求', value: 'ご利用月ごとに請求書を発行' },
	{ label: '支払方法', value: '請求書払い（銀行振込）' },
]
/** 仮名 (ひらがな・カタカナ・中黒・長音)。英中の文に出たら訳し漏れ。 */
const KANA = /[぀-ヿㇰ-ㇿｦ-ﾟ]/

/** plans.yml の文字列を一時ファイル経由で `loadTiers` に読ませる (陽性・陰性対照用)。 */
function tiersFromText(text) {
	const dir = mkdtempSync(join(tmpdir(), 't2444-'))
	try {
		const path = join(dir, 'plans.yml')
		writeFileSync(path, text)
		return loadTiers(path)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

/** 公開の tier と Pro の public: false・featured の決まりを検査する。 */
function assertPublicTiers(tiers) {
	const publicCodes = tiers.filter((t) => t.public === true).map((t) => t.code)
	assert.deepEqual(publicCodes, ['free', 'light', 'enterprise'], '公開の tier')
	const pro = tiers.find((t) => t.code === 'pro')
	assert.ok(pro, 'pro の tier が消えた (public: false にするだけで消さない)')
	assert.equal(pro.public, false, 'pro は public: false')
	const featured = tiers.filter((t) => t.featured === true).map((t) => t.code)
	assert.deepEqual(featured, ['light'], 'featured は Light だけ')
}

/** plans.yml の 1 tier のブロック (`  - code: <code>` から次の tier の手前まで) */
function tierBlock(yml, code) {
	const start = yml.indexOf(`  - code: ${code}`)
	assert.ok(start >= 0, `plans.yml に ${code} が無い`)
	const next = yml.indexOf('\n  - code: ', start + 1)
	return yml.slice(start, next < 0 ? undefined : next)
}

/** Light の CTA が副ボタンの配色 (`variant: "secondary"`) を持たないこと。 */
function assertLightPrimary(yml) {
	assert.doesNotMatch(tierBlock(yml, 'light'), /variant:\s*"secondary"/, 'Light の CTA が副ボタンの配色のまま')
}

const PLANS_TEXT = readFileSync(PLANS_YML, 'utf8')
const TIERS = loadTiers()
const byCode = (code) => TIERS.find((t) => t.code === code)

test('公開の tier は free / light / enterprise。pro は tier として残り public: false', () => {
	assertPublicTiers(TIERS)
	const pro = byCode('pro')
	for (const k of ['price', 'price_display', 'price_incl_display', 'price_unit']) assert.ok(!(k in pro), `pro.${k} が残っている`)
	assert.equal(pro.max_contracts, 2)
	assert.equal(pro.included_hours, 20)
})

test('陰性対照: pro の public を true にした plans.yml は落ちる', () => {
	const proBlock = tierBlock(PLANS_TEXT, 'pro')
	// 改行は CRLF でも LF でもよいように \r?\n で見る
	assert.match(proBlock, /\r?\n {4}public: false\r?\n/)
	const proPublic = PLANS_TEXT.replace(proBlock, proBlock.replace(/(\r?\n) {4}public: false(\r?\n)/, '$1    public: true$2'))
	assert.throws(() => assertPublicTiers(tiersFromText(proPublic)))
	// 陽性対照: 写しそのものは通る
	assertPublicTiers(tiersFromText(PLANS_TEXT))
})

test('featured は HOBBY (code は light) だけで、名前は HOBBY、max_contracts は 1', () => {
	assert.equal(byCode('light').featured, true)
	assert.equal(byCode('light').name, 'HOBBY')
	assert.equal(byCode('light').max_contracts, 1)
	for (const t of TIERS.filter((x) => x.code !== 'light')) assert.equal(t.featured, false, `${t.code} が featured`)
})

test('Light の CTA は主ボタンの配色 (variant: "secondary" を持たない)', () => {
	assertLightPrimary(PLANS_TEXT)
	const light = tierBlock(PLANS_TEXT, 'light')
	const broken = PLANS_TEXT.replace(light, light.replace('kind: "download"', 'kind: "download"\n      variant: "secondary"'))
	assert.throws(() => assertLightPrimary(broken), '陰性対照: secondary を足すと落ちる')
})

test('Enterprise: アカウント単価と維持管理費用の注記・囲みの見出しと本文がデザインと同じ', () => {
	const ent = byCode('enterprise')
	assert.equal(ent.price, 8000)
	assert.equal(ent.price_display, '8,000')
	assert.equal(ent.price_incl_display, '8,800')
	assert.equal(ent.price_unit, PRICE_UNIT)
	assert.equal(ent.price_note, PRICE_NOTE)
	assert.equal(ent.note_title, NOTE_TITLE)
	assert.equal(ent.note, NOTE)
	assert.equal(ent.min_seats, 1)
	assert.deepEqual(loadSpecs('enterprise'), ENTERPRISE_SPECS)
})

test('pricing-cards.html: どのカードも金額・単位・税を出し、price_note は金額の直下、summary はお見積りのプランで出さない', () => {
	const src = read('_includes/pricing-cards.html')
	assert.doesNotMatch(src, /plan\.quote_note/, 'カードに quote_note の表示が残っている')
	assert.doesNotMatch(src, /\{%-? if plan\.quote_label %\}/, 'カードにお見積りの表示の分岐が残っている')
	const price = src.indexOf('plan.price_display')
	const note = src.indexOf('{%- if plan.price_note %}')
	const unless = src.indexOf('{%- unless plan.quote_label %}')
	const summary = src.indexOf('plan.summary', unless)
	const endUnless = src.indexOf('{%- endunless %}', unless)
	assert.ok(price >= 0 && note > price, 'price_note の分岐が金額の後に無い')
	assert.ok(unless > note && summary > unless && endUnless > summary, 'summary がお見積りのプランで出ない分岐の中に無い')
	// 英中は l10n から引く
	assert.match(src, /pc_T\.price_unit \| default: plan\.price_unit/)
	assert.match(src, /pc_T\.price_note \| default: plan\.price_note/)
	// note の汎用の分岐は残り、囲み (note_title) は l10n から引く
	assert.match(src, /\{%-? if plan\.note %\}/)
	assert.match(src, /pc_T\.note_title \| default: plan\.note_title/)
	// デザインの直書きの色を持ち込まない
	assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, 'pricing-cards.html に直書きの色がある')
})

for (const [lang, accountRe, quoteRe, unit, note] of [
	['en', /\baccount\b/, /quote/i, '/ account / month', '+ maintenance fee / month'],
	['zh-tw', /帳號/, /報價/, '/ 帳號 / 月', '+ 維護管理費用 / 月'],
]) {
	test(`l10n (${lang}): enterprise の price_unit は用語集のアカウントの語を含み、price_note は維持管理費用の注記`, () => {
		const yml = read(`_data/l10n/${lang}/plans.yml`)
		const block = yml.slice(yml.indexOf('  enterprise:'))
		const field = (k) => (block.match(new RegExp(`^ {4}${k}: "(.*)"$`, 'm')) ?? [])[1]
		assert.match(field('price_unit') ?? '', accountRe)
		assert.equal(field('price_unit'), unit)
		assert.equal(field('price_note'), note)
		// docs の #team の「Enterprise プランの内容」が引くお見積りの訳は用語集の語を含む
		assert.match(field('quote_label') ?? '', quoteRe)
		for (const k of ['price_unit', 'price_note', 'quote_note', 'note_title', 'note']) {
			const v = field(k) ?? ''
			assert.ok(v.trim() !== '', `${k} が空`)
			assert.doesNotMatch(v, KANA, `${k} に仮名: ${v}`)
		}
	})
}

test('jekyll.yml: アカウント単価の単位・維持管理費用の注記の grep と相談導線の grep がある', () => {
	const ci = read('.github/workflows/jekyll.yml')
	assert.ok(ci.includes(`grep -q '${PRICE_UNIT}' _site/price/index.html`), 'アカウント単価の単位の grep が無い')
	assert.ok(ci.includes(`grep -q '${PRICE_NOTE}' _site/price/index.html`), '維持管理費用の注記の grep が無い')
	assert.ok(ci.includes(`grep -q 'href="/enterprise/inquiry/"' _site/price/index.html`), '相談導線の grep が消えた')
})

test('境界値: HOBBY の合計時間は included_hours × max_contracts = 5 で、手書きの契約の本数と込み時間に無い時間が無い', () => {
	const light = byCode('light')
	assert.equal(light.included_hours * light.max_contracts, 5)
	const hours = new Set(['light', 'free', 'enterprise', 'pro'].map((c) => String(byCode(c).included_hours)))
	for (const rel of ['_data/plans.yml', '_includes/pricing-cards.html']) {
		const src = read(rel)
		assert.doesNotMatch(src, /[0-9０-９]\s?契約/, `${rel} に契約の本数の手書き`)
		const odd = [...src.matchAll(/月\s?(\d+)\s?時間/g)].filter((m) => !hours.has(m[1])).map((m) => m[0])
		assert.deepEqual(odd, [], `${rel} に込み時間に無い「月 N 時間」の手書き`)
	}
})
