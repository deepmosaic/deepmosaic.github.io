// 検出の段の数と名前が、3 言語の使い方・トップで同じことを確かめる。
//
//   - 段は「準備 → 検出 → 解析 → モザイクの精緻化」の 4 つ (精緻化を使わないときは 3 つ)。
//   - 「前処理」は動画によって加わる段なので、使い方の 1 文だけに書く。
//
// 実行: npm test (node --test)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const count = (s, word) => s.split(word).length - 1

const LANGS = [
	{
		docs: '_includes/docs/03-detect.html', top: 'index.html', faq: '_data/faq.yml', spec: '_data/spec.yml',
		flow: '準備 → 検出 → 解析 → モザイクの精緻化', four: '4 段階（', three: '3 段階）', pre: '前処理',
		stat: ['_data/site.yml', '- value: "4 段階"'],
	},
	{
		docs: '_includes/docs/en/03-detect.html', top: 'en/index.html', faq: '_data/l10n/en/faq.yml', spec: '_data/l10n/en/spec.yml',
		flow: '"Prepare", "Detect", "Analyze", and "Refine mosaic"', topFlow: 'Prepare → Detect → Analyze → Refine mosaic',
		four: 'goes through 4 stages', three: '3 stages when', pre: /preprocess/i,
		stat: ['en/index.html', '|4 stages"'],
	},
	{
		docs: '_includes/docs/zh-tw/03-detect.html', top: 'zh-tw/index.html', faq: '_data/l10n/zh-tw/faq.yml', spec: '_data/l10n/zh-tw/spec.yml',
		flow: '準備 → 偵測 → 分析 → 精修馬賽克', four: '4 個階段進行（', three: '3 個階段）', pre: '前置處理',
		stat: ['zh-tw/index.html', '|4 個階段"'],
	},
]

test('使い方の検出の段は 4 つ (精緻化なしは 3 つ) で、「前処理」は加わることがある段として 1 回だけ書く', () => {
	for (const l of LANGS) {
		const html = read(l.docs)
		assert.ok(html.includes(l.flow), `${l.docs}: 段の並び`)
		assert.ok(html.includes(l.four), `${l.docs}: 4 段`)
		assert.ok(html.includes(l.three), `${l.docs}: 3 段`)
		assert.equal(count(html, l.pre), 1, `${l.docs}: 前処理の数`)
		assert.doesNotMatch(html, /5 ?段|5[ -]stage|5 個?階段/, l.docs)
	}
})

test('トップの検出の段と段の数は使い方と同じ', () => {
	for (const l of LANGS) {
		const html = read(l.top)
		assert.ok(html.includes(l.topFlow ?? l.flow), `${l.top}: 段の並び`)
		assert.ok(html.includes(l.three), `${l.top}: 3 段`)
		assert.equal(count(html, l.pre), 0, `${l.top}: 前処理`)
		assert.ok(read(l.stat[0]).includes(l.stat[1]), `${l.stat[0]}: 段の数`)
	}
})

test('FAQ と動作環境の注記に「前処理」を書かない', () => {
	for (const l of LANGS) {
		for (const rel of [l.faq, l.spec]) assert.equal(count(read(rel), l.pre), 0, rel)
	}
})
