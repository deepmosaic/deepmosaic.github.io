// docs 第 4 章「編集」(`_includes/docs/04-edit.html`) のタイムライン編集の記述と、
// キーボードショートカット表がアプリの画面と 1:1 であることを固定する回帰テスト。
//
//   node --test src/lib/docs-edit-timeline.test.js
//
// 守りたい契約:
//   1. 目次 (`_data/docs_toc.yml` の desktop) は**追加のみ** — 既存の節 ID (契約の 20 個を含む) は
//      1 つも消えず、新しい 8 個 (NEW_SECTIONS) が目次と本文の両方にある
//   2. ショートカット表 (`#shortcuts`) の行はアプリのショートカットのうち docs に載せる
//      SHORTCUT_ROW_COUNT 個と、ID・分類・キーが並び順まで一致する
//      (下の EDIT_SHORTCUTS_FIXTURE が写し。アプリの割当を変えたら、ここと表を同時に直す)
//   3. タイムライン編集の各機能 (FEATURES の列挙) に本文が触れている
//   4. 新しいスクリーンショット 8 枚 (NEW_SCREENSHOTS) を参照している
//
// 読み取りはこのファイル内で完結させる (`docs-web-refresh.test.js` と同じ流儀)。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { LEGACY_DOCS_IDS, extractImages, parseTocIds } from './docs-check.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8')

/** Liquid の `{% comment %}` を落とす (表示されない文字列は検査対象外)。 */
const stripComments = (source) => source.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '')

/** タグを落とし、空白を 1 つに潰した素の文字列。 */
const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')

/** `<section id="…">` から対応する `</section>` までの中身。見つからなければ null。 */
function sectionOf(html, id) {
	const start = html.indexOf(`<section id="${id}"`)
	if (start < 0) return null
	const end = html.indexOf('</section>', start)
	return end < 0 ? null : html.slice(start, end)
}

/**
 * キーの欄の表記をキーの並びに戻す。`/` と空白は「どれか」、`+` は「同時押し」の区切り
 * (`+` そのもののキーは単独の `+` として残す)。アプリのキーの並びと同じ平たい並びになる。
 *   `Ctrl+Shift+K` → [Ctrl, Shift, K] / `+ / =` → [+, =] / `J / K / L` → [J, K, L]
 */
function keyTokens(cellHtml) {
	const tokens = []
	for (const part of textOf(cellHtml).trim().split(/\s*\/\s*|\s+/)) {
		if (part === '') continue
		if (part === '+') tokens.push('+')
		else tokens.push(...part.split('+').filter((k) => k !== ''))
	}
	return tokens
}

/**
 * ショートカット表の行を `{ id, group, keys }` にする。分類の欄は `rowspan` で束ねるので、
 * 束ねた数を超えて続く行は分類を `null` にする (rowspan の数え間違いで表が崩れるのを検出する)。
 */
function shortcutRows(sectionHtml) {
	const rows = []
	let group = null
	let remaining = 0
	for (const row of sectionHtml.matchAll(/<tr data-shortcut="([^"]+)">([\s\S]*?)<\/tr>/g)) {
		const cells = [...row[2].matchAll(/<td(?:\s+rowspan="(\d+)")?[^>]*>([\s\S]*?)<\/td>/g)]
		if (cells.length === 3) {
			group = textOf(cells[0][2]).trim()
			remaining = Number(cells[0][1] ?? 1)
		}
		const keysCell = cells.length === 3 ? cells[1] : cells[0]
		remaining -= 1
		rows.push({ id: row[1], group: remaining >= 0 ? group : null, keys: keysCell ? keyTokens(keysCell[2]) : [] })
	}
	return rows
}

// ── アプリのショートカットの写し ───────────────────────────────────────────
//
// アプリの画面のショートカットのうち docs に載せるもの。並びもアプリと同じ。
// 形: [id, group, keys] (keys はアプリのキーの並びのまま)。例外は carry_lock の 1 個だけで、アプリの
// `['Shift ×2']` は表のキー欄 (`<kbd>Shift</kbd> ×2`) を keyTokens が空白で割るので ['Shift', '×2'] と写す。
// 範囲選択と曲げ (mouse_vertex_marquee / mouse_vertex_bend) と、
// motion_key_here / tracking_mode_toggle を含み、製品版の画面に出ない motion_fusion_toggle は含まない。
// motion_key_here / tracking_mode_toggle はアプリの並びで bbox_rotate_ccw の直後。
const EDIT_SHORTCUTS_FIXTURE = [
	['play_pause', '再生', ['Space']],
	['jkl_transport', '再生', ['J', 'K', 'L']],
	['mute_toggle', '再生', ['V']],
	['speed_down', '再生', [',']],
	['speed_up', '再生', ['.']],
	['blank_only_toggle', '再生', ['B']],
	['step_fwd', 'フレーム移動', ['→']],
	['step_back', 'フレーム移動', ['←']],
	['carry_lock', 'フレーム移動', ['Shift', '×2']],
	['step_fwd_10', 'フレーム移動', ['PageDown']],
	['step_back_10', 'フレーム移動', ['PageUp']],
	['go_start', 'フレーム移動', ['Home']],
	['go_end', 'フレーム移動', ['End']],
	['jump_prev_empty', 'フレーム移動', ['[']],
	['jump_next_empty', 'フレーム移動', [']']],
	['jump_prev_detected', 'フレーム移動', ['6']],
	['jump_next_detected', 'フレーム移動', ['7']],
	['frame_zoom_in', 'ズーム・表示', ['+', '=']],
	['frame_zoom_out', 'ズーム・表示', ['-']],
	['frame_zoom_reset', 'ズーム・表示', ['0']],
	['hud_toggle', 'ズーム・表示', ['H']],
	['preview_mode_toggle', 'ズーム・表示', ['M']],
	['class_menu_toggle', 'ズーム・表示', ['C']],
	['bbox_add_single', 'BBox 編集', ['1']],
	['bbox_add_persistent', 'BBox 編集', ['2']],
	['avoid_add_single', 'BBox 編集', ['3']],
	['avoid_add_persistent', 'BBox 編集', ['4']],
	['bbox_shape_ellipse', 'BBox 編集', ['W']],
	['bbox_shape_polygon', 'BBox 編集', ['O']],
	['delete_bbox', 'BBox 編集', ['Delete']],
	['delete_track', 'BBox 編集', ['Shift', 'Delete']],
	['bbox_copy', 'BBox 編集', ['Ctrl', 'C']],
	['bbox_paste', 'BBox 編集', ['Ctrl', 'V']],
	['bbox_bridge', 'BBox 編集', ['Y']],
	['bbox_bridge_mid', 'BBox 編集', ['Shift', 'Y']],
	['bbox_bridge_cancel', 'BBox 編集', ['Esc']],
	['undo_frame', 'BBox 編集', ['Ctrl', 'Z']],
	['bbox_rotate_cw', 'BBox 編集', ['Q']],
	['bbox_rotate_ccw', 'BBox 編集', ['Shift', 'Q']],
	['motion_key_here', 'BBox 編集', ['F']],
	['tracking_mode_toggle', 'BBox 編集', ['X']],
	['mosaic_panel_open', 'ツール', ['G']],
	['scene_split', 'ツール', ['Ctrl', 'K']],
	['timeline_clip_split', 'タイムライン', ['Ctrl', 'Shift', 'K']],
	['timeline_clip_delete', 'タイムライン', ['Backspace']],
	['timeline_undo', 'タイムライン', ['Ctrl', 'Shift', 'Z']],
	['timeline_redo', 'タイムライン', ['Ctrl', 'Shift', 'Y']],
	['timeline_nudge_back', 'タイムライン', ['Ctrl', '←']],
	['timeline_nudge_fwd', 'タイムライン', ['Ctrl', '→']],
	['timeline_duplicate', 'タイムライン', ['Ctrl', 'D']],
	['timeline_copy', 'タイムライン', ['Ctrl', 'C']],
	['timeline_paste', 'タイムライン', ['Ctrl', 'V']],
	['timeline_delete', 'タイムライン', ['Delete']],
	['timeline_tool_select', 'タイムライン', ['V']],
	['timeline_tool_range', 'タイムライン', ['R']],
	['person_gallery_toggle', 'ページ', ['P']],
	['media_panel_toggle', 'ページ', ['A']],
	['timeline_panel_toggle', 'ページ', ['T']],
	['timeline_collapse_toggle', 'ページ', ['Ctrl', 'Shift', 'T']],
	['encode_dialog_open', 'ページ', ['Ctrl', 'Enter']],
	['open_folder', 'ページ', ['Ctrl', 'Shift', 'O']],
	['premiere_send', 'ページ', ['Ctrl', 'Shift', 'P']],
	['mouse_wheel_step', 'マウス', ['ホイール']],
	['mouse_wheel_zoom', 'マウス', ['Ctrl', 'ホイール']],
	['mouse_pan', 'マウス', ['Ctrl', '左ドラッグ']],
	['mouse_draw', 'マウス', ['左ドラッグ']],
	['mouse_dblclick_delete', 'マウス', ['ダブルクリック']],
	['mouse_rotate_handle', 'マウス', ['ドラッグ']],
	['mouse_vertex_drag', 'マウス', ['ドラッグ']],
	['mouse_vertex_add', 'マウス', ['ダブルクリック']],
	['mouse_vertex_delete', 'マウス', ['クリック', 'Delete']],
	['mouse_handle_drag', 'マウス', ['ドラッグ']],
	['mouse_anchor_alt_drag', 'マウス', ['Alt', 'ドラッグ']],
	['mouse_anchor_alt_click', 'マウス', ['Alt', 'クリック']],
	['mouse_anchor_ctrl_click', 'マウス', ['Ctrl', 'クリック']],
	['mouse_edge_click_add', 'マウス', ['クリック']],
	['mouse_vertex_marquee', 'マウス', ['Shift', '左ドラッグ']],
	['mouse_vertex_bend', 'マウス', ['ドラッグ']],
	['mouse_context_menu', 'マウス', ['右クリック']],
	['mouse_eraser', 'マウス', ['E', '右ドラッグ']],
].map(([id, group, keys]) => ({ id, group, keys }))

/**
 * 表の行数 (= 写しの数)。凡例専用の「マウス」の 18 個と carry_lock も数に含む (owner が無いだけで凡例にも表にも載る)。
 * ID をすべて削除 (delete_track = Shift+Delete、delete_bbox の直後) と BBox のコピー / 貼り付け (bbox_copy / bbox_paste、delete_track の直後) と BBox A→B をつなぐ
 * (bbox_bridge = Y、中間地点の bbox_bridge_mid = Shift+Y、凡例専用の bbox_bridge_cancel = Esc、bbox_paste の直後) も含む。
 * 前 / 次の検出のあるフレームへ (jump_prev_detected = 6 / jump_next_detected = 7、jump_next_empty の直後) も含む。
 * 範囲モードの切り替え (timeline_tool_select = V / timeline_tool_range = R、timeline_delete の直後) も含む。
 */
const SHORTCUT_ROW_COUNT = 80

/** タイムライン編集の節。/docs/#… の深いリンクになるので、変えるときは参照元も直す。 */
const NEW_SECTIONS = [
	'edit-sidebar',
	'timeline-edit',
	'edit-media',
	'edit-text',
	'edit-watermark',
	'edit-audio',
	'edit-fade',
	'edit-transition',
]

/** 既存の desktop 目次の ID (契約の 20 個を含む)。追加のみで、1 つも消さない。 */
const PRE_T513_TOC_IDS = [
	'about', 'install', 'setup', 'layout', 'theme',
	'license', 'plan', 'account', 'support',
	'import', 'detect-options', 'batch', 'detect', 'queue',
	'edit-overview', 'edit-player', 'edit-zoom', 'edit-bbox', 'edit-scenes', 'edit-toolbar', 'edit-mosaic', 'edit-persons', 'shortcuts',
	'edit-encode', 'timecode', 'encode-progress', 'project-io', 'premiere', 'review',
	'update', 'data', 'uninstall', 'usage', 'spec', 'trouble', 'web',
	'team',
]

/** 新しいスクリーンショット (アプリの撮影の道具が出すファイル名)。 */
const NEW_SCREENSHOTS = [
	'/assets/img/screenshots/edit-sidebar-media.webp',
	'/assets/img/screenshots/edit-timeline-clips.webp',
	'/assets/img/screenshots/edit-timeline-menu.webp',
	'/assets/img/screenshots/edit-text.webp',
	'/assets/img/screenshots/edit-watermark.webp',
	'/assets/img/screenshots/edit-audio.webp',
	'/assets/img/screenshots/edit-fade.webp',
	'/assets/img/screenshots/edit-transition.webp',
]

const edit = stripComments(read('_includes', 'docs', '04-edit.html'))
const desktopToc = parseTocIds(read('_data', 'docs_toc.yml')).desktop ?? []

// ── 読み取り部品のすり抜け防止 ─────────────────────────────────────────────

test('keyTokens は同時押し (+) と「どれか」(/) をアプリのキーの並びと同じ平たい並びにする', () => {
	// Arrange / Act / Assert
	assert.deepEqual(keyTokens('<kbd>Ctrl+Shift+K</kbd>'), ['Ctrl', 'Shift', 'K'])
	assert.deepEqual(keyTokens('<kbd>+</kbd> / <kbd>=</kbd>'), ['+', '='])
	assert.deepEqual(keyTokens('<kbd>J</kbd> / <kbd>K</kbd> / <kbd>L</kbd>'), ['J', 'K', 'L'])
	assert.deepEqual(keyTokens('<kbd>Ctrl</kbd>+ホイール'), ['Ctrl', 'ホイール'])
	assert.deepEqual(keyTokens('<kbd>-</kbd>'), ['-'])
})

test('shortcutRows は rowspan を超えて続く行の分類を null にする (表の崩れを見逃さない)', () => {
	// Arrange
	const html =
		'<tr data-shortcut="a"><td rowspan="1">再生</td><td><kbd>V</kbd></td><td>x</td></tr>' +
		'<tr data-shortcut="b"><td><kbd>B</kbd></td><td>y</td></tr>'

	// Act
	const rows = shortcutRows(html)

	// Assert
	assert.deepEqual(rows, [
		{ id: 'a', group: '再生', keys: ['V'] },
		{ id: 'b', group: null, keys: ['B'] },
	])
})

test(`写しは ${SHORTCUT_ROW_COUNT} 個で、ID の重複も docs に載せない群も無い`, () => {
	// Arrange
	const ids = EDIT_SHORTCUTS_FIXTURE.map((s) => s.id)

	// Act / Assert
	assert.equal(EDIT_SHORTCUTS_FIXTURE.length, SHORTCUT_ROW_COUNT)
	assert.equal(new Set(ids).size, ids.length, '写しに重複した ID がある')
	assert.ok(!ids.some((id) => id.startsWith('annotation_')), 'docs に載せない annotation_* が写しにある')
	assert.ok(!EDIT_SHORTCUTS_FIXTURE.some((s) => s.group === 'アノテーション'), 'docs に載せない分類が写しにある')
	assert.ok(!ids.includes('motion_fusion_toggle'), '製品版の画面に出ない motion_fusion_toggle が写しにある')
})

// ── 目次 (追加のみ) ────────────────────────────────────────────────────────

test('目次は追加のみ — 既存の ID (契約の 20 個を含む) が 1 つも消えていない', () => {
	// Arrange
	const required = [...new Set([...PRE_T513_TOC_IDS, ...LEGACY_DOCS_IDS])]

	// Act
	const missing = required.filter((id) => !desktopToc.includes(id))

	// Assert
	assert.ok(desktopToc.length > 0, 'Desktop 版の目次が読めない')
	assert.deepEqual(missing, [], `目次から消えた ID: ${missing.join(', ')}`)
})

for (const id of NEW_SECTIONS) {
	test(`#${id} の節が 04-edit の本文と目次の両方にある`, () => {
		// Arrange / Act / Assert
		assert.ok(sectionOf(edit, id), `04-edit.html に <section id="${id}"> が無い`)
		assert.ok(desktopToc.includes(id), `docs_toc.yml の desktop に ${id} が無い`)
	})
}

test('新しい節は目次でも本文でも同じ順に並ぶ (目次の現在位置表示が前後しない)', () => {
	// Arrange
	const inBody = NEW_SECTIONS.map((id) => edit.indexOf(`<section id="${id}"`))
	const inToc = NEW_SECTIONS.map((id) => desktopToc.indexOf(id))

	// Act
	const sorted = (xs) => [...xs].sort((a, b) => a - b)

	// Assert (見つからない節があると全部 -1 で「並んでいる」ことになるので先に止める)
	assert.ok(inBody.every((i) => i >= 0), `04-edit.html に無い節がある: ${inBody.join(', ')}`)
	assert.ok(inToc.every((i) => i >= 0), `目次に無い節がある: ${inToc.join(', ')}`)
	assert.deepEqual(inBody, sorted(inBody), '04-edit.html の節の順が NEW_SECTIONS と違う')
	assert.deepEqual(inToc, sorted(inToc), '目次の順が NEW_SECTIONS と違う')
})

// ── ショートカット表 (アプリの画面と 1:1) ─────────────────────────────

test(`ショートカット表は ${SHORTCUT_ROW_COUNT} 行で、すべての行が data-shortcut を持つ`, () => {
	// Arrange
	const section = sectionOf(edit, 'shortcuts')
	assert.ok(section, '#shortcuts が無い')
	const tbody = section.match(/<tbody>([\s\S]*?)<\/tbody>/)
	assert.ok(tbody, '#shortcuts に <tbody> が無い')

	// Act
	const allRows = tbody[1].match(/<tr\b/g) ?? []
	const idRows = shortcutRows(tbody[1])

	// Assert
	assert.equal(allRows.length, SHORTCUT_ROW_COUNT, `<tr> の数: ${allRows.length}`)
	assert.equal(idRows.length, allRows.length, 'data-shortcut の無い行がある')
})

test('ショートカット表の ID・分類・キーがアプリの写しと並び順まで一致する', () => {
	// Arrange
	const section = sectionOf(edit, 'shortcuts') ?? ''

	// Act
	const rows = shortcutRows(section)

	// Assert
	assert.deepEqual(rows, EDIT_SHORTCUTS_FIXTURE)
})

test('ショートカットの節は Delete の効き先 (最後に操作した場所) を説明している', () => {
	// Arrange
	const text = textOf(sectionOf(edit, 'shortcuts') ?? '')

	// Act / Assert
	assert.match(text, /最後に(操作|触)/, `Delete の効き先が書かれていない: ${text.slice(0, 200)}`)
})

test('Ctrl+C / Ctrl+V の行は効き先 (プレイヤー / タイムライン) を書き分けている', () => {
	// Arrange
	const section = sectionOf(edit, 'shortcuts') ?? ''
	const rowText = (id) => {
		const m = section.match(new RegExp(`<tr data-shortcut="${id}">([\\s\\S]*?)</tr>`))
		return m ? textOf(m[1]) : ''
	}

	// Act / Assert
	for (const id of ['bbox_copy', 'bbox_paste']) {
		assert.match(rowText(id), /最後にプレイヤーを操作したとき/, `${id} の行に効き先が無い`)
	}
	for (const id of ['timeline_copy', 'timeline_paste']) {
		assert.match(rowText(id), /最後にタイムラインを操作したとき/, `${id} の行に効き先が無い`)
	}
})

test('Y の行はつなぐ操作 (開始と終了・右クリック・Ctrl+Z) と効き先を書き、Shift+Y の行は中間地点、Esc の行はやめる', () => {
	// Arrange
	const section = sectionOf(edit, 'shortcuts') ?? ''
	const rowText = (id) => {
		const m = section.match(new RegExp(`<tr data-shortcut="${id}">([\\s\\S]*?)</tr>`))
		return m ? textOf(m[1]) : ''
	}
	assert.equal(rowText('no_such_row'), '', '陰性対照: 無い行は空')

	// Act
	const bridge = rowText('bbox_bridge')
	const mid = rowText('bbox_bridge_mid')
	const cancel = rowText('bbox_bridge_cancel')

	// Assert
	for (const word of ['つなぐ元', 'つなぐ', 'ここからつなぐ', 'ここへつなぐ', 'Ctrl+Z', '最後にプレイヤーを操作したとき']) {
		assert.ok(bridge.includes(word), `bbox_bridge の行に「${word}」が無い: ${bridge}`)
	}
	for (const word of ['中間地点', '中間地点にする', 'つなぐ元']) {
		assert.ok(mid.includes(word), `bbox_bridge_mid の行に「${word}」が無い: ${mid}`)
	}
	assert.match(cancel, /つなぐ元を解除/)
	assert.match(cancel, /やめる/, 'Esc の行に地点を置いた後にやめることが無い')
	assert.doesNotMatch(cancel, /つないでいる間/, 'つなぐ処理はキューで進むので、Esc で中止する「つないでいる間」は無い')
})

// ── タイムライン編集の各機能 ────────────────────────

/** [節 ID, その節が触れるべき語]。語はアプリの画面の表記に合わせる。 */
const FEATURE_WORDS = [
	['edit-sidebar', ['メディア', 'テキスト', '透かし', '音声', 'フェード', 'トランジション', 'ドロワー', '幅', 'ダブルクリック']],
	['timeline-edit', ['トリム', '分割', '削除', '並べ替え', '空白', 'フィルムストリップ', '履歴', '右クリック', '複製', 'コピー', 'ペースト', '高さ', '折りたた']],
	['edit-media', ['動画', '音声', '画像', 'タイムラインに追加', '透かしに設定', '5 秒', 'モザイク']],
	['edit-text', ['ゴシック', '游ゴシック', '明朝', 'MS ゴシック', 'BIZ UDゴシック', '太字', 'テキストレーン', 'ドラッグ']],
	['edit-watermark', ['画像', '位置', '大きさ', '不透明度', '余白']],
	['edit-audio', ['BGM', '波形', '音量', 'ミュート', 'フェードイン', 'フェードアウト']],
	['edit-fade', ['フェードイン', 'フェードアウト', '先頭へ', '末尾へ']],
	['edit-transition', ['ディゾルブ', 'ワイプ', 'スライド', '黒フェード', '白フェード', '継ぎ目']],
	['edit-player', ['消しゴム', '✕', 'この ID をすべて削除']],
	['edit-overview', ['ツールチップ', 'サイドバー']],
]

for (const [id, words] of FEATURE_WORDS) {
	test(`#${id} は ${words.join(' / ')} に触れている`, () => {
		// Arrange
		const section = sectionOf(edit, id)
		assert.ok(section, `#${id} が無い`)
		const text = textOf(section)

		// Act
		const missing = words.filter((w) => !text.includes(w))

		// Assert
		assert.deepEqual(missing, [], `#${id} が触れていない語: ${missing.join(' / ')}`)
	})
}

test('テキストのフォントは 5 種類と書いてある (アプリの画面のフォントの数と同じ)', () => {
	// Arrange
	const text = textOf(sectionOf(edit, 'edit-text') ?? '')

	// Act / Assert
	assert.match(text, /5 種類/, `フォントの数が書かれていない: ${text.slice(0, 200)}`)
})

test('取り込んだ素材には AI 検出のモザイクがかからないと断ってある', () => {
	// Arrange
	const text = textOf(sectionOf(edit, 'edit-media') ?? '')

	// Act / Assert
	assert.match(text, /検出の対象外/, `素材が検出の対象外であることが書かれていない: ${text.slice(0, 200)}`)
})

// ── 新しいスクリーンショット ──────────────────────────────────

test('新しい 8 枚をそれぞれ 1 回ずつ、alt と width / height 付きで参照している', () => {
	// Arrange
	const images = extractImages(edit)

	// Act
	const problems = NEW_SCREENSHOTS.flatMap((src) => {
		const hits = images.filter((img) => img.src === src)
		if (hits.length !== 1) return [`${src} の参照が ${hits.length} 回`]
		const [img] = hits
		return img.alt && img.width && img.height ? [] : [`${src} に alt / width / height が揃っていない`]
	})

	// Assert
	assert.deepEqual(problems, [])
})
