// docs のデスクトップ版のサインインの手順が、アプリの中で完結する今の画面 (メールアドレス → 確認コード) の
// とおりに書かれていることの回帰テスト (3 言語)。
//
//   node --test src/lib/site-copy-sign-in-inapp.test.js
//
//   - 02-account #license: 「メールアドレス」欄・「確認コード」欄・「確認してサインイン」・「コードを再送」を書き、
//     ブラウザの認証画面へ移る手順を書かない。英中は確認コードのメールが日本語であることを書く。
//   - 06-ops #trouble: 確認コードの再送はサインイン画面の「コードを再送」で、認証画面での再送を書かない。
//   - 07-team #team: 組織コードで参加するときもメールアドレスを入れ、ブラウザでの認証を書かない。
//   - Shift を押しながらの入口を書かない。
//
// 読み取りはこのファイル内で完結させる。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

/** Liquid のコメントを落とし、タグを落として空白を 1 つに潰した素の文字列。 */
const textOf = (html) =>
	html
		.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')
		.replace(/<[^>]*>/g, '')
		.replace(/\s+/g, ' ')
		.trim()

/** `<section id="…">` から対応する `</section>` までの中身。見つからなければ null。 */
function sectionOf(html, id) {
	const start = html.indexOf(`<section id="${id}"`)
	if (start < 0) return null
	const end = html.indexOf('</section>', start)
	return end < 0 ? null : html.slice(start, end)
}

const section = (file, id) => {
	const sec = sectionOf(read(file), id)
	assert.ok(sec, `${file} の #${id} 節が見つからない`)
	return sec
}

/** `<h3 …>title</h3>` の直後から次の `<h3` までの HTML。無ければ null。 */
function afterHeading(html, title) {
	const marker = `>${title}</h3>`
	const at = html.indexOf(marker)
	if (at < 0) return null
	const start = at + marker.length
	const end = html.indexOf('<h3', start)
	return end < 0 ? html.slice(start) : html.slice(start, end)
}

const DOCS = { ja: '_includes/docs', en: '_includes/docs/en', 'zh-tw': '_includes/docs/zh-tw' }
const LANGS = Object.keys(DOCS)
const docFile = (lang, name) => `${DOCS[lang]}/${name}`

/** 画面の語を引用の形にする (en は "…"、ja / zh は「…」)。 */
const quote = (lang, word) => (lang === 'en' ? `"${word}"` : `「${word}」`)

// ---- アプリの画面の文 ----
const EMAIL = { ja: 'メールアドレス', en: 'Email address', 'zh-tw': '電子郵件地址' }
const CODE = { ja: '確認コード', en: 'Confirmation code', 'zh-tw': '驗證碼' }
const VERIFY = { ja: '確認してサインイン', en: 'Verify and sign in', 'zh-tw': '驗證並登入' }
const RESEND = { ja: 'コードを再送', en: 'Resend code', 'zh-tw': '重新寄送驗證碼' }
const MAIL_JA = { en: 'The email with the confirmation code is in Japanese.', 'zh-tw': '驗證碼電子郵件為日文。' }
const MAIL_JA_JA = '確認コードのメールは日本語です。'
const BROWSER_AUTH = {
	ja: /認証画面|ブラウザ/,
	en: /authentication screen|in your browser|browser opens/i,
	'zh-tw': /驗證畫面|瀏覽器會開啟|瀏覽器的/,
}
const NO_BROWSER = { ja: 'ブラウザは開きません', en: 'no browser opens', 'zh-tw': '不會開啟瀏覽器' }
const SIX_DIGIT = { ja: '6 桁', en: '6-digit', 'zh-tw': '6 位數' }

const TROUBLE_ITEM = {
	ja: '確認コードのメールが届かない場合',
	en: "If the confirmation code email doesn't arrive",
	'zh-tw': '收不到驗證碼郵件時',
}
const TROUBLE_AUTH = { ja: '認証画面', en: 'sign-in page', 'zh-tw': '驗證畫面' }
const OPENING_PAGE = { ja: '「認証画面に移動しています…」', en: 'Opening the sign-in page…', 'zh-tw': '正在前往登入頁面…' }

const JOIN_HEADING = { ja: '組織コードで参加する', en: 'Joining with an organization code', 'zh-tw': '以組織代碼加入' }
const NEXT_HEADING = {
	ja: '案内メールのリンクから参加する',
	en: 'Joining from the link in the welcome email',
	'zh-tw': '從開通通知郵件中的連結加入',
}
const EMAIL_FIELD = { ja: '「メールアドレス」欄', en: '"Email address" field', 'zh-tw': '「電子郵件地址」欄' }
const BROWSER_WORD = { ja: 'ブラウザ', en: /browser/i, 'zh-tw': '瀏覽器' }

for (const lang of LANGS) {
	test(`02-account #license: 「サインインする」の手順と表にアプリの中の画面の語があり、ブラウザの認証画面を書かない (${lang})`, () => {
		const text = textOf(section(docFile(lang, '02-account.html'), 'license'))
		for (const word of [EMAIL[lang], CODE[lang], VERIFY[lang], RESEND[lang]]) {
			assert.ok(text.includes(quote(lang, word)), `#license に ${quote(lang, word)} が無い`)
		}
		assert.ok(text.includes(SIX_DIGIT[lang]), `#license に「${SIX_DIGIT[lang]}」が無い`)
		assert.ok(text.includes(NO_BROWSER[lang]), `陰性対照: #license に「${NO_BROWSER[lang]}」が無い`)
		const rest = text.replaceAll(NO_BROWSER[lang], '')
		assert.doesNotMatch(rest, BROWSER_AUTH[lang], `#license にブラウザの認証画面の手順が残っている`)
		assert.ok(!text.includes('Shift'), '#license に Shift の入口を書いている')
	})

	if (lang === 'ja') {
		test('02-account #license: ja には確認コードのメールが日本語である注記を書かない (ja)', () => {
			const text = textOf(section(docFile(lang, '02-account.html'), 'license'))
			assert.ok(text.includes(CODE.ja), '陽性対照: #license が読めていない')
			assert.ok(!text.includes(MAIL_JA_JA), `ja に「${MAIL_JA_JA}」を書いている`)
		})
	} else {
		test(`02-account #license: 確認コードのメールが日本語であることを書く (${lang})`, () => {
			const text = textOf(section(docFile(lang, '02-account.html'), 'license'))
			assert.ok(text.includes(MAIL_JA[lang]), `#license に「${MAIL_JA[lang]}」が無い`)
		})
	}

	test(`06-ops #trouble: 確認コードの再送はサインイン画面の「コードを再送」 (${lang})`, () => {
		const sec = section(docFile(lang, '06-ops.html'), 'trouble')
		const items = [...sec.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => textOf(m[1]))
		const item = items.find((t) => t.startsWith(TROUBLE_ITEM[lang]))
		assert.ok(item, `#trouble に「${TROUBLE_ITEM[lang]}」の箇条が無い`)
		assert.ok(item.includes(RESEND[lang]), `再送の箇条に「${RESEND[lang]}」が無い: ${item}`)
		assert.ok(!item.includes(TROUBLE_AUTH[lang]), `再送の箇条に「${TROUBLE_AUTH[lang]}」が残っている: ${item}`)
		assert.ok(textOf(sec).includes(OPENING_PAGE[lang]), `陽性対照: 「${OPENING_PAGE[lang]}」の箇条が無い`)
	})

	test(`07-team #team: 組織コードで参加する手順にメールアドレスの欄があり、ブラウザでの認証を書かない (${lang})`, () => {
		const sec = section(docFile(lang, '07-team.html'), 'team')
		const block = afterHeading(sec, JOIN_HEADING[lang])
		assert.ok(block, `#team に「${JOIN_HEADING[lang]}」の小見出しが無い`)
		const blockEnd = sec.indexOf(block) + block.length
		assert.ok(sec.slice(blockEnd).startsWith('<h3'), '切り出しの終わりが小見出しではない')
		assert.ok(
			sec.slice(blockEnd, sec.indexOf('</h3>', blockEnd)).includes(NEXT_HEADING[lang]),
			`切り出しの終わりが「${NEXT_HEADING[lang]}」ではない`,
		)
		const text = textOf(block)
		assert.ok(text.includes(EMAIL_FIELD[lang]), `参加の手順に ${EMAIL_FIELD[lang]} が無い: ${text}`)
		const browser = BROWSER_WORD[lang]
		if (browser instanceof RegExp) assert.doesNotMatch(text, browser)
		else assert.ok(!text.includes(browser), `参加の手順に「${browser}」が残っている: ${text}`)
	})
}
