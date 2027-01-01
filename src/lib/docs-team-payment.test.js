// docs「組織（Enterprise）」の**お支払い方法**の仕様テスト。
//
//   node --test src/lib/docs-team-payment.test.js
//
// 組織の月額は、ご利用開始日から 1 か月ごとの月次請求書による**銀行振込**で、日割り・カードの自動更新・お支払いのリンクは無い。
// ここでは**広げすぎ (カード / リンク / 日割りが残る) と狭めすぎ (銀行振込が消える)**の両方を固定する。
// 以前にカードで契約した組織の操作 (決済ポータル) は段落 1 つに限って残す。
//
// 読み取りはこのファイル内で完結させる (`docs-team-quote.test.js` と同じ流儀)。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const TEAM_DOC = join(HERE, '..', '..', '_includes', 'docs', '07-team.html')

/** タグを落とした素の文字列。 */
const textOf = (html) => html.replace(/<[^>]*>/g, '')

/** Liquid の `{% comment %}` を落とす (表示される本文だけを検査する)。 */
const stripComments = (source) => source.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')

/** `<div class="kv-key">ラベル</div>` に続く `kv-val` の中身。見つからなければ null。 */
function kvValue(html, label) {
	const re = new RegExp(
		`<div class="kv-key">${label}</div>\\s*<div class="kv-val">([\\s\\S]*?)</div>`,
	)
	const m = html.match(re)
	return m === null ? null : textOf(m[1])
}

const html = stripComments(readFileSync(TEAM_DOC, 'utf8'))
const docText = textOf(html)

test('kvValue は無いラベルなら null を返す (検査のすり抜けを防ぐ)', () => {
	// Arrange / Act
	const found = kvValue(html, '存在しないラベル')

	// Assert
	assert.equal(found, null)
})

test('お支払い方法の行は請求書による銀行振込だけを案内する', () => {
	// Arrange
	const value = kvValue(html, 'お支払い方法')
	assert.ok(value, 'お支払い方法の行が無い')

	// Act / Assert
	assert.match(value, /請求書/, `請求書に触れていない: ${value}`)
	assert.match(value, /銀行振込/, `銀行振込に触れていない: ${value}`)
	assert.match(value, /振込手数料はお客様のご負担/, `振込手数料の負担が書かれていない: ${value}`)
	assert.doesNotMatch(value, /クレジットカード/, `法人で使えないカード払いを案内している: ${value}`)
})

test('ご請求のサイクルは初回から 1 か月分・以後はご利用開始日と同じ日で、日割りが無いと書いてある', () => {
	// Arrange
	const value = kvValue(html, 'ご請求のサイクル')
	assert.ok(value, 'ご請求のサイクルの行が無い')

	// Act / Assert
	assert.match(value, /最初のご入金を当社が確認した日/, `ご利用開始日の説明が無い: ${value}`)
	assert.match(value, /毎月、ご利用開始日と同じ日（同じ日が無い月は末日）/, `請求の日の説明が無い: ${value}`)
	assert.match(value, /ご入金を待たずに 1 か月ごとに進みます/, `ご利用期間の進み方が無い: ${value}`)
	assert.doesNotMatch(value, /毎月 ?1 ?日|月末まで|確認した月の分だけ/, `暦の月で区切る説明が残っている: ${value}`)
	assert.match(value, /日割りはありません/, `日割りが無いことが書かれていない: ${value}`)
	assert.match(value, /30 日/, `標準の支払期日が書かれていない: ${value}`)
	assert.doesNotMatch(value, /自動決済|自動更新/, `カードの自動更新が残っている: ${value}`)
})

test('アカウント数の変更と解約は、暦の月でなく請求書・請求期間で区切る', () => {
	// Arrange
	const seats = kvValue(html, 'アカウント数の変更')
	const cancel = kvValue(html, '解約')

	// Act / Assert
	assert.match(seats, /追加した日からその 1 か月ごとの請求期間の末日までの差額を日割りで次回のご請求に加算/)
	assert.match(seats, /減らす分は次の請求期間の初日から適用/)
	assert.match(cancel, /お申し出の日を含む 1 か月ごとの請求期間の末日まで/)
	assert.match(cancel, /次の請求期間からの請求を停止/)
	assert.match(cancel, /日割りの返金はありません/)
	assert.match(cancel, /最低契約期間を定めるご契約の解約は、取引条件書の定めによります/)
	assert.doesNotMatch(`${seats}${cancel}`, /翌月|月末|当月/)
})

test('英中の組織の章も、同じ請求の日・ご利用期間・解約の区切りを書き、前の決まりの文が無い', () => {
	const cases = {
		en: {
			has: [/every month on the same day as your start date/, /without waiting for payment/, /billing period that includes the day of your request/, /prorated difference from the day they are added/, /Reductions apply from the first day of the next billing period/, /minimum contract period/],
			stale: /each month of use|months whose payment we have confirmed|following month/,
		},
		'zh-tw': {
			has: [/每月在與開始使用日相同的日期/, /無需等待入帳，使用期間會逐月延續/, /包含提出日在內的每月請款期間的最後一天/, /差額按日比例計算，加計於下次請款/, /自下一個請款期間的第一天起適用/, /最低合約期間/],
			stale: /每個使用月份|已確認入帳的月份|次月以後/,
		},
	}
	for (const [lang, { has, stale }] of Object.entries(cases)) {
		const text = textOf(stripComments(readFileSync(TEAM_DOC.replace(/07-team\.html$/, `${lang}/07-team.html`), 'utf8')))
		for (const re of has) assert.match(text, re, `${lang}: ${re}`)
		assert.doesNotMatch(text, stale, `${lang}: 前の決まりの文が残っている`)
	}
})

test('導入の流れにお支払いのリンク・日割り・カードの即時決済が無い', () => {
	// Arrange
	const stale = ['ご利用月ごとに、その月の分', '確認した月の分だけ', 'お支払いのリンク', '初月はご利用開始日から月末までの日割り', '即時決済', '請求書払い（銀行振込またはクレジットカード']

	// Act
	const found = stale.filter((phrase) => docText.includes(phrase))

	// Assert
	assert.deepEqual(found, [], `前の決まりの説明が残っている: ${found.join(' / ')}`)
	assert.match(docText, /最初の 1 か月分（日割りはありません）の請求書をお送りします/)
})

test('決済ポータルは以前のカード契約の組織に限って案内する (新規の契約に広げない)', () => {
	// Arrange
	const lines = docText.split('\n').filter((line) => line.includes('決済ポータル'))

	// Act / Assert
	assert.equal(kvValue(html, '決済ポータル'), null, '決済ポータルの行が新規の契約向けに残っている')
	assert.ok(lines.length >= 1, 'カード契約の組織向けの案内が消えている')
	for (const line of lines) {
		assert.match(line, /以前にクレジットカードでご契約/, `ポータルの条件が緩められている: ${line}`)
	}
})

test('請求書の節に、メールでも届く事と、画面で開ける事・PDF で保存できる事が書いてある', () => {
	// Arrange
	const section = docText.slice(docText.indexOf('請求書（表示と PDF）'))
	assert.ok(section.startsWith('請求書（表示と PDF）'), '請求書の節が無い')

	// Act / Assert
	assert.match(section, /請求書はメールでもお送りします/)
	assert.match(section, /「表示」を押すと、請求書が画面の中で開きます/)
	assert.match(section, /「PDF をダウンロード」で保存できます/)
	assert.doesNotMatch(section, /アプリの「請求書」から請求書を開いたり|「請求書はまだありません。」/)
})

// 支払後に「未払い」のまま見えるという問い合わせへの案内 (カード契約の組織の請求書タブ)。
test('請求書の節に、支払済みへの反映の遅れと「更新」の案内がある', () => {
	// Arrange
	const section = docText.slice(docText.indexOf('請求書（表示と PDF）'))

	// Act / Assert
	assert.match(section, /以前にクレジットカードでご契約いただいた組織では[^\n]*状態が「支払済み」に変わるまで少し時間がかかることがあります/)
	assert.match(section, /「更新」で最新の状態を取り直せます/)
})
