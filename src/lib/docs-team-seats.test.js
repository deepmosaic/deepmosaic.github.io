// docs「組織（Enterprise）」の**アカウント数の下限**の文言の仕様テスト。
//
//   node --test src/lib/docs-team-seats.test.js
//
// アカウント数の下限は **最低アカウント数 / 使用中の数 / ご契約時のアカウント数** の一番大きい数。
//
// 数値は手書きせず `_data/plans.yml` の `min_seats` から取る — 手書きすると
// 「plans.yml だけ直して docs が古い」という乖離が起き、実在しない条件を広告することになる。
//
// 読み取りはこのファイル内で完結させる (他に読み手がいないため lib 化しない)。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { loadTiers } from './plans-yml.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const TEAM_DOC = join(HERE, '..', '..', '_includes', 'docs', '07-team.html')

/** 下限を説明している定義表の行のキー。文言を動かすならこのキーごと動かすこと。 */
const SEAT_FLOOR_KEY = '減らせる下限'

/**
 * 変更操作そのものを説明している行のキー。
 * 「下限」を説明する行の 2 行上にあり、ここが「増やせます」に戻ると
 * 同じ表の中で「減らせる下限」と矛盾する (実装と揃える)。
 */
const SEAT_CHANGE_KEY = 'アカウント数の変更'

/** `.kv-key` が `key` の行の `.kv-val` を全部返す (0 件なら空配列)。 */
function kvValues(html, key) {
	const re = new RegExp(`<div class="kv-key">${key}</div>\\s*<div class="kv-val">([\\s\\S]*?)</div>`, 'g')
	return [...html.matchAll(re)].map((m) => m[1])
}

/** タグを落とした素の文字列。 */
const textOf = (html) => html.replace(/<[^>]*>/g, '')

const html = readFileSync(TEAM_DOC, 'utf8')

const enterprise = loadTiers().find((t) => t.code === 'enterprise')
assert.ok(enterprise, 'plans.yml に enterprise が無い')
const minSeats = enterprise.min_seats

test('kvValues はキーが無ければ空を返す (検査のすり抜けを防ぐ)', () => {
	// Arrange / Act
	const found = kvValues(html, '存在しないキー')

	// Assert
	assert.deepEqual(found, [])
})

test(`定義表に「${SEAT_FLOOR_KEY}」の行がちょうど 1 つある`, () => {
	// Arrange / Act
	const rows = kvValues(html, SEAT_FLOOR_KEY)

	// Assert
	assert.equal(rows.length, 1, `${SEAT_FLOOR_KEY} の行が ${rows.length} 個ある`)
})

test('下限の説明の数値は plans.yml の min_seats だけ (手書きの数を持たない)', () => {
	// Arrange
	const [row] = kvValues(html, SEAT_FLOOR_KEY)

	// Act
	const numbers = [...new Set(textOf(row).match(/\d+/g) ?? [])]

	// Assert
	assert.deepEqual(numbers, [String(minSeats)])
	assert.ok(
		textOf(row).includes(`${minSeats} アカウント`),
		`下限 (${minSeats} アカウント) が書かれていない: ${textOf(row)}`,
	)
})

test('下限にはご契約時のアカウント数と使用中の数も書く', () => {
	// Arrange
	const [row] = kvValues(html, SEAT_FLOOR_KEY)

	// Act / Assert
	assert.match(textOf(row), /ご契約時のアカウント数/)
	assert.match(textOf(row), /使用中/)
	assert.match(textOf(row), /期限内の招待/)
})

test(`「${SEAT_CHANGE_KEY}」は増やす側だけを書かない (下限の行と矛盾させない)`, () => {
	// Arrange
	const rows = kvValues(html, SEAT_CHANGE_KEY)
	assert.equal(rows.length, 1, `${SEAT_CHANGE_KEY} の行が ${rows.length} 個ある`)

	// Act
	const text = textOf(rows[0])

	// Assert
	assert.match(text, /増減/, `減らせる旨が書かれていない: ${text}`)
})

// 管理者は「組織の管理」の「アカウント数」で増減できる。差額の日割りと、減らす分が効く日も書く。
test(`「${SEAT_CHANGE_KEY}」は、アプリの「アカウント数」で変えられると案内する`, () => {
	// Arrange
	const [row] = kvValues(html, SEAT_CHANGE_KEY)
	assert.ok(row, `${SEAT_CHANGE_KEY} の行が無い`)

	// Act
	const text = textOf(row)

	// Assert
	assert.match(text, /管理者が「組織の管理」＞「アカウント数」で増減できます/, `変える場所が書かれていない: ${text}`)
	assert.doesNotMatch(text, /導入相談|「請求」/, `アプリでできない時の案内が残っている: ${text}`)
})

test('アプリの画面からアカウント数を変えられない・予約を取り消せない、という文が無い (3 言語)', () => {
	const cases = [
		[TEAM_DOC, /この画面からは変更できません|この画面から予約を取り消せません/, /次回更新から減ります/],
		[TEAM_DOC.replace(/07-team\.html$/, 'en/07-team.html'), /you can't make the change on this screen|you can't cancel the scheduled reduction on this screen/, /goes down from the next renewal/],
		[TEAM_DOC.replace(/07-team\.html$/, 'zh-tw/07-team.html'), /但無法在此畫面變更|無法在此畫面取消預約/, /自下次續約起減少/],
	]
	for (const [file, stale, reduce] of cases) {
		const text = textOf(readFileSync(file, 'utf8'))
		assert.doesNotMatch(text, stale, file)
		assert.match(text, reduce, file)
	}
})
