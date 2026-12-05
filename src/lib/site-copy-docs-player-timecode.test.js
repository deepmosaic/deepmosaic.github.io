// docs 第 4 章「編集」のプレイヤーの時刻の表示と、検出のあるフレームへ移るショートカットが、
// 今の画面のとおりに書かれていることの回帰テスト (3 言語)。
//
//   node --test src/lib/site-copy-docs-player-timecode.test.js
//
//   - #edit-player の「シーク」の行: 時刻はタイムコード (例と、29.97 / 59.94 fps のドロップフレームの形) で、フレーム番号の表示 (frame N / M) を書かない。
//   - #shortcuts: 「6」「7」の行が「]」の行の直後にあり、文はアプリの画面の文。群「フレーム移動」の rowspan が行の数と合う。
//   - #shortcuts に「5」の行は無い (開発の環境だけのキー)。
//
// 読み取りはこのファイル内で完結させる。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

/** タグを落とし、空白を 1 つに潰した素の文字列。 */
const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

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

const ROW_RE =
	/<div class="kv-row(?: kv-alt)?">\s*<div class="kv-key">([\s\S]*?)<\/div>\s*<div class="kv-val">([\s\S]*?)<\/div>\s*<\/div>/g

/** Liquid の include を落とした kv-key の文字列。 */
const keyText = (html) => textOf(html.replace(/\{%[\s\S]*?%\}/g, ''))

/** `kv-key` の文字列が `key` の行の `kv-val` の HTML。無ければ null。 */
const kvRowHtml = (html, key) => [...html.matchAll(ROW_RE)].find((m) => keyText(m[1]) === key)?.[2] ?? null

const DOCS = { ja: '_includes/docs', en: '_includes/docs/en', 'zh-tw': '_includes/docs/zh-tw' }
const LANGS = Object.keys(DOCS)
const docFile = (lang, name) => `${DOCS[lang]}/${name}`

// ---- アプリの画面の文 ----
const SEEK_KEY = { ja: 'シーク', en: 'Seek', 'zh-tw': '跳轉' }
const DROP_FRAME_WORD = { ja: 'ドロップフレーム', en: 'drop-frame', 'zh-tw': '丟格' }
const DETECTED_JUMP = {
	ja: ['前の検出のあるフレームへ', '次の検出のあるフレームへ'],
	en: ['Previous frame with detections', 'Next frame with detections'],
	'zh-tw': ['上一個有偵測結果的影格', '下一個有偵測結果的影格'],
}
const FRAME_GROUP = { ja: 'フレーム移動', en: 'Frame navigation', 'zh-tw': '影格移動' }

const FRAME_N_OF_M = /frame\s*N\s*\/\s*M/i
const FRAME_NUMBER_SHOWN = /\bframe\s+\d[\d,]*\s*\/\s*\d/i

const TR_RE = /<tr data-shortcut="([^"]+)">([\s\S]*?)<\/tr>/g
const TD_RE = /<td([^>]*)>([\s\S]*?)<\/td>/g

/** `#shortcuts` の節の行 ({ id, cells: [{ attrs, html }] }) を出てくる順に。 */
function shortcutRows(lang) {
	const sec = section(docFile(lang, '04-edit.html'), 'shortcuts')
	return [...sec.matchAll(TR_RE)].map((m) => ({
		id: m[1],
		cells: [...m[2].matchAll(TD_RE)].map((c) => ({ attrs: c[1], html: c[2] })),
	}))
}

for (const lang of LANGS) {
	test(`04-edit #edit-player: シークの行は時刻をタイムコードで書き、フレーム番号の表示を書かない (${lang})`, () => {
		const row = kvRowHtml(section(docFile(lang, '04-edit.html'), 'edit-player'), SEEK_KEY[lang])
		assert.ok(row !== null, `#edit-player に「${SEEK_KEY[lang]}」の行が無い`)
		const text = textOf(row)
		for (const want of ['00:00:04:22 / 00:18:04:17', 'HH:MM:SS:FF', 'HH:MM:SS;FF', '29.97 / 59.94 fps', DROP_FRAME_WORD[lang]]) {
			assert.ok(text.includes(want), `シークの行に「${want}」が無い: ${text}`)
		}
		assert.doesNotMatch(text, FRAME_N_OF_M)
	})

	test(`04-edit #edit-player: 節のどこにもフレーム番号の表示 (frame N / M) を書かない (${lang})`, () => {
		const text = textOf(section(docFile(lang, '04-edit.html'), 'edit-player'))
		assert.doesNotMatch(text, FRAME_N_OF_M)
		assert.doesNotMatch(text, FRAME_NUMBER_SHOWN)
	})

	test(`04-edit #shortcuts: 「6」「7」の行は「]」の行の直後で、文はアプリの画面の文 (${lang})`, () => {
		const rows = shortcutRows(lang)
		const ids = rows.map((r) => r.id)
		const at = ids.indexOf('jump_next_empty')
		assert.ok(at >= 0, '#shortcuts に jump_next_empty の行が無い')
		assert.deepEqual(ids.slice(at, at + 4), ['jump_next_empty', 'jump_prev_detected', 'jump_next_detected', 'frame_zoom_in'])
		for (const [offset, key, label] of [
			[1, '6', DETECTED_JUMP[lang][0]],
			[2, '7', DETECTED_JUMP[lang][1]],
		]) {
			const { id, cells } = rows[at + offset]
			assert.equal(cells.length, 2, `${id} の行のセルの数`)
			assert.equal(textOf(cells[0].html), key)
			assert.equal(textOf(cells[1].html), label)
		}
	})

	test(`04-edit #shortcuts: 群「フレーム移動」の rowspan は群の行の数と同じ (${lang})`, () => {
		const rows = shortcutRows(lang)
		const ids = rows.map((r) => r.id)
		const first = ids.indexOf('step_fwd')
		const last = ids.indexOf('jump_next_detected')
		assert.ok(first >= 0 && last > first, 'step_fwd から jump_next_detected までの行が無い')
		const groupCell = rows[first].cells[0]
		const span = groupCell.attrs.match(/rowspan="(\d+)"/)
		assert.ok(span, 'step_fwd の行の 1 つ目のセルに rowspan が無い')
		assert.equal(textOf(groupCell.html), FRAME_GROUP[lang])
		assert.equal(Number(span[1]), last - first + 1)
	})

	test(`04-edit #shortcuts: 「5」の行は無い (${lang})`, () => {
		const sec = section(docFile(lang, '04-edit.html'), 'shortcuts')
		assert.ok(sec.includes('<kbd>4</kbd>'), '陽性対照: 「4」の行 (avoid_add_persistent) が無い')
		assert.ok(sec.includes('data-shortcut="avoid_add_persistent"'))
		assert.ok(!sec.includes('<kbd>5</kbd>'), '#shortcuts に「5」の行がある')
		assert.ok(!sec.includes('data-shortcut="dev_frame_capture"'))
	})
}
