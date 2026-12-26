// 料金のカード (HOBBY) の summary に括弧の注記 (商用の制作・法人の契約・経費精算) を載せない回帰テスト。
//
//   node --test src/lib/site-copy-hobby-summary-note.test.js
//
//   - 対象は ja の `_data/plans.yml` と英中の `_data/l10n/<lang>/plans.yml` の light の summary。
//   - 括弧の前の文 (個人のご契約に限ります など) は残し、文末の句点を重ねない。
//
// 読み取りはこのファイル内で完結させる (`site-copy-free-window.test.js` と同じ流儀)。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { loadTiers } from './plans-yml.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n')

/** 英中の l10n の `tiers.light.summary` (1 行の二重引用符の形だけ)。 */
function l10nLightSummary(lang) {
	const yml = read(`_data/l10n/${lang}/plans.yml`)
	const m = yml.match(/^ {2}light:\n {4}summary: "(.*)"$/m)
	assert.ok(m, `${lang}: light の summary が無い`)
	return m[1]
}

const CASES = [
	{
		lang: 'ja',
		summary: () => loadTiers().find((t) => t.code === 'light')?.summary,
		forbidden: [/商用の制作/, /経費精算/, /法人のご契約/, /[（）()]/],
		kept: /個人のご契約に限ります。$/,
	},
	{
		lang: 'en',
		summary: () => l10nLightSummary('en'),
		forbidden: [/commercial work/i, /reimburse/i, /companies can't subscribe/i, /[()]/],
		kept: /For individual subscriptions only\.$/,
	},
	{
		lang: 'zh-tw',
		summary: () => l10nLightSummary('zh-tw'),
		forbidden: [/商業製作/, /報銷/, /法人不得訂閱/, /[（）()]/],
		kept: /僅限個人訂閱。$/,
	},
]

for (const c of CASES) {
	test(`${c.lang}: light の summary に商用・法人・経費精算の注記が無く、個人に限る文は残る`, () => {
		const summary = c.summary()
		assert.ok(typeof summary === 'string' && summary.length > 0, `${c.lang}: summary が無い`)
		for (const re of c.forbidden) assert.doesNotMatch(summary, re, `${c.lang}: 注記が残っている`)
		assert.match(summary, c.kept, `${c.lang}: 個人に限る文が無いか、文末が崩れている`)
		assert.doesNotMatch(summary, /[。.]{2,}$/, `${c.lang}: 文末の句点が重なっている`)
	})
}
