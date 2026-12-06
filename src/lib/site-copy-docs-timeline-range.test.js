// docs 第 4 章「編集」のタイムラインの範囲モード・シーンの帯の右クリック・動画だけ表示・
// 追加のウィンドウの連動・ショートカットの V / R が、今の画面のとおりに書かれていることの回帰テスト (3 言語)。
//
//   node --test src/lib/site-copy-docs-timeline-range.test.js
//
//   - #timeline-edit: 範囲モードの行に切り替えの語・4 つの選択肢・Esc、分割・削除の行に取り消しのキーと回避マスク。
//   - #shortcuts: V (選択) / R (範囲) の行が Delete (タイムライン) の行の直後にあり、文はアプリの画面の文。
//     群「タイムライン」の rowspan が行の数と合う。ミュートの行と箇条 (と #edit-player のミュートの行) に V の効き先がある。
//   - #edit-scenes: 帯の右クリックで「モザイク設定を開く」。右クリックの行にも同じ項目。
//   - #edit-zoom: 「動画だけ表示」の行に Esc と、隠している間も使える 6 / 7 / M。
//   - #edit-overview: 追加のウィンドウは開いたときから連動がオンで、「既定でオフ」を書かない。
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

/** 節の中の kv-key の文字列を出てくる順に。 */
const kvKeys = (html) => [...html.matchAll(ROW_RE)].map((m) => keyText(m[1]))

const DOCS = { ja: '_includes/docs', en: '_includes/docs/en', 'zh-tw': '_includes/docs/zh-tw' }
const LANGS = Object.keys(DOCS)
const docFile = (lang, name) => `${DOCS[lang]}/${name}`
const edit = (lang, id) => section(docFile(lang, '04-edit.html'), id)

const TR_RE = /<tr data-shortcut="([^"]+)">([\s\S]*?)<\/tr>/g
const TD_RE = /<td([^>]*)>([\s\S]*?)<\/td>/g
const LI_RE = /<li>([\s\S]*?)<\/li>/g

/** `#shortcuts` の節の行 ({ id, cells: [{ attrs, html }] }) を出てくる順に。 */
function shortcutRows(lang) {
	return [...edit(lang, 'shortcuts').matchAll(TR_RE)].map((m) => ({
		id: m[1],
		cells: [...m[2].matchAll(TD_RE)].map((c) => ({ attrs: c[1], html: c[2] })),
	}))
}

const rowOf = (rows, id) => {
	const row = rows.find((r) => r.id === id)
	assert.ok(row, `#shortcuts に ${id} の行が無い`)
	return row
}

// ---- アプリの画面の文 ----
const TOOL = { ja: ['選択', '範囲'], en: ['Select', 'Range'], 'zh-tw': ['選取', '範圍'] }
const RANGE_OPTIONS = {
	ja: ['この範囲をシーンとして分割', 'この範囲のモザイクをすべて削除', 'クラスを指定して削除', 'キャンセル'],
	en: ['Split this range into a scene', 'Delete all mosaic areas in this range', 'Delete by class', 'Cancel'],
	'zh-tw': ['將此範圍分割為場景', '刪除此範圍內的所有馬賽克', '指定類別刪除', '取消'],
}
const RANGE_KEY = { ja: '範囲モード（R）', en: 'Range mode (R)', 'zh-tw': '範圍模式（R）' }
const RANGE_OPS_KEY = { ja: '範囲の分割・削除', en: 'Splitting and deleting a range', 'zh-tw': '範圍的分割與刪除' }
const SPLIT_KEY = { ja: '分割（Ctrl+K / Ctrl+Shift+K）', en: 'Split (Ctrl+K / Ctrl+Shift+K)', 'zh-tw': '分割（Ctrl+K / Ctrl+Shift+K）' }
const AVOID_WORD = { ja: '回避マスク', en: 'exclusion masks', 'zh-tw': '排除遮罩' }
const TOOL_ROWS = {
	ja: ['選択モードにする（最後にタイムラインを操作したとき）', '範囲モードにする（最後にタイムラインを操作したとき）'],
	en: ['Switch to select mode (when the timeline was used last)', 'Switch to range mode (when the timeline was used last)'],
	'zh-tw': ['切換為選取模式（最後操作的是時間軸時）', '切換為範圍模式（最後操作的是時間軸時）'],
}
const TIMELINE_GROUP = { ja: 'タイムライン', en: 'Timeline', 'zh-tw': '時間軸' }
const MUTE_PLAYER = { ja: '最後にプレイヤーを操作したとき', en: 'when you last worked in the player', 'zh-tw': '最後操作的是播放器時' }
const MUTE_KEY = { ja: 'ミュート（V）', en: 'Mute (V)', 'zh-tw': '靜音（V）' }
const OPEN_MOSAIC = { ja: 'モザイク設定を開く', en: 'Open mosaic settings', 'zh-tw': '開啟馬賽克設定' }
const SCENE_TAB = { ja: 'シーン別', en: 'By scene', 'zh-tw': '依場景' }
const RIGHT_CLICK_KEY = { ja: '右クリック', en: 'Right-click', 'zh-tw': '按一下右鍵' }
const VIDEO_ONLY = { ja: '動画だけ表示', en: 'Video only', 'zh-tw': '僅顯示影片' }
const LINK_ON = {
	ja: '追加したウィンドウは、開いたときからスイッチがオンです',
	en: 'An added window opens with the switch on',
	'zh-tw': '新增的視窗在開啟時開關即為開啟',
}
const LINK_OFF_DEFAULT = { ja: /既定でオフ/, en: /off by default/i, 'zh-tw': /預設為關閉/ }
const FRAME_LINK_HINT = { ja: 'メインウィンドウと連動', en: 'Link with the main window', 'zh-tw': '與主視窗連動' }

for (const lang of LANGS) {
	test(`04-edit #timeline-edit: 範囲モードの行に切り替えの語・4 つの選択肢・Esc がある (${lang})`, () => {
		const row = kvRowHtml(edit(lang, 'timeline-edit'), RANGE_KEY[lang])
		assert.ok(row !== null, `#timeline-edit に「${RANGE_KEY[lang]}」の行が無い`)
		const text = textOf(row)
		for (const word of [...TOOL[lang], ...RANGE_OPTIONS[lang], 'Esc']) {
			assert.ok(text.includes(word), `範囲モードの行に「${word}」が無い: ${text}`)
		}
	})

	test(`04-edit #timeline-edit: 分割・削除の行に Ctrl+Shift+Z と Ctrl+Z と回避マスクがある (${lang})`, () => {
		const sec = edit(lang, 'timeline-edit')
		const row = kvRowHtml(sec, RANGE_OPS_KEY[lang])
		assert.ok(row !== null, `#timeline-edit に「${RANGE_OPS_KEY[lang]}」の行が無い`)
		const text = textOf(row)
		for (const word of ['Ctrl+Shift+Z', 'Ctrl+Z', AVOID_WORD[lang], ...RANGE_OPTIONS[lang].slice(0, 3)]) {
			assert.ok(text.includes(word), `分割・削除の行に「${word}」が無い: ${text}`)
		}
		const keys = kvKeys(sec)
		const at = keys.indexOf(SPLIT_KEY[lang])
		assert.ok(at >= 0, `陽性対照: 「${SPLIT_KEY[lang]}」の行が無い: ${keys}`)
		assert.deepEqual(keys.slice(at + 1, at + 3), [RANGE_KEY[lang], RANGE_OPS_KEY[lang]], `分割の行の直後の並びが違う: ${keys}`)
	})

	test(`04-edit #shortcuts: V / R の行は Delete (タイムライン) の直後で、文はアプリの画面の文 (${lang})`, () => {
		const rows = shortcutRows(lang)
		const ids = rows.map((r) => r.id)
		const at = ids.indexOf('timeline_delete')
		assert.ok(at >= 0, '陽性対照: timeline_delete の行が無い')
		assert.deepEqual(ids.slice(at + 1, at + 4), ['timeline_tool_select', 'timeline_tool_range', 'person_gallery_toggle'])
		const expected = [
			['timeline_tool_select', 'V', TOOL_ROWS[lang][0]],
			['timeline_tool_range', 'R', TOOL_ROWS[lang][1]],
		]
		for (const [id, key, label] of expected) {
			const row = rowOf(rows, id)
			assert.equal(textOf(row.cells[0].html), key, `${id} のキーが違う`)
			assert.equal(textOf(row.cells[1].html), label, `${id} の文がアプリの画面の文と違う`)
		}
	})

	test(`04-edit #shortcuts: 群「タイムライン」の rowspan は群の行の数と同じ (${lang})`, () => {
		const rows = shortcutRows(lang)
		const first = rowOf(rows, 'timeline_clip_split')
		const span = first.cells[0].attrs.match(/rowspan="(\d+)"/)
		assert.ok(span, 'timeline_clip_split の行の分類に rowspan が無い')
		assert.equal(textOf(first.cells[0].html), TIMELINE_GROUP[lang])
		const ids = rows.map((r) => r.id)
		const count = ids.indexOf('timeline_tool_range') - ids.indexOf('timeline_clip_split') + 1
		assert.equal(count, 12, `群「タイムライン」の行の数が違う: ${count}`)
		assert.equal(Number(span[1]), count, `rowspan (${span[1]}) が行の数 (${count}) と違う`)
	})

	test(`04-edit #shortcuts と #edit-player: ミュートの行と箇条に V の効き先がある (${lang})`, () => {
		const rows = shortcutRows(lang)
		const mute = rowOf(rows, 'mute_toggle')
		assert.ok(textOf(mute.cells[1].html).includes(MUTE_PLAYER[lang]), `ミュートの行に効き先が無い: ${mute.cells[1].html}`)
		const items = [...edit(lang, 'shortcuts').matchAll(LI_RE)].map((m) => m[1])
		const vItem = items.find((li) => li.includes('<kbd>V</kbd>'))
		assert.ok(vItem, '#shortcuts の箇条に V の効き先が無い')
		assert.ok(vItem.includes('<kbd>R</kbd>'), `V の箇条に R が無い: ${vItem}`)
		const player = kvRowHtml(edit(lang, 'edit-player'), MUTE_KEY[lang])
		assert.ok(player !== null, `#edit-player に「${MUTE_KEY[lang]}」の行が無い`)
		assert.ok(textOf(player).includes(MUTE_PLAYER[lang]), `#edit-player のミュートの行に効き先が無い: ${player}`)
	})

	test(`04-edit #edit-scenes と #shortcuts: シーンの帯の右クリックで「モザイク設定を開く」 (${lang})`, () => {
		const row = kvRowHtml(edit(lang, 'edit-scenes'), RIGHT_CLICK_KEY[lang])
		assert.ok(row !== null, `#edit-scenes に「${RIGHT_CLICK_KEY[lang]}」の行が無い`)
		const text = textOf(row)
		assert.ok(text.includes(OPEN_MOSAIC[lang]), text)
		assert.ok(text.includes(SCENE_TAB[lang]), text)
		assert.ok(row.includes('href="#edit-mosaic"'), row)
		const menu = rowOf(shortcutRows(lang), 'mouse_context_menu')
		assert.ok(textOf(menu.cells.map((c) => c.html).join(' ')).includes(OPEN_MOSAIC[lang]), '右クリックの行に「モザイク設定を開く」が無い')
	})

	test(`04-edit #edit-zoom: 「動画だけ表示」の行に Esc と 6 / 7 / M がある (${lang})`, () => {
		const row = kvRowHtml(edit(lang, 'edit-zoom'), VIDEO_ONLY[lang])
		assert.ok(row !== null, `#edit-zoom に「${VIDEO_ONLY[lang]}」の行が無い`)
		for (const key of ['Esc', '6', '7', 'M']) {
			assert.ok(row.includes(`<kbd>${key}</kbd>`), `動画だけ表示の行に ${key} が無い: ${row}`)
		}
	})

	test(`04-edit #edit-overview: 追加のウィンドウは開いたときから連動がオン (${lang})`, () => {
		const text = textOf(edit(lang, 'edit-overview'))
		assert.ok(text.includes(FRAME_LINK_HINT[lang]), `陽性対照: 「${FRAME_LINK_HINT[lang]}」が無い`)
		assert.ok(text.includes(LINK_ON[lang]), `連動の既定がオンと書かれていない`)
		assert.doesNotMatch(text, LINK_OFF_DEFAULT[lang])
	})
}
