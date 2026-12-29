#!/usr/bin/env node
// デスクトップ API の英語の仕様書 (docs/api/reference/index.html) を、アプリのリポの生成の道具で作って置く。
// 案内の原稿 (GUIDES) も、同じアプリのリポからバイトのまま写す。
//
//   node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> [--work-dir <フォルダ>] [--check-mode output|inputs]
//   node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> --check [--work-dir <フォルダ>]
//
//   - 作る: 生成 → 公開の前の検査 → 目次のリンクの直し → CSP の meta の差し込みと、案内の原稿の検査が全部通ったときだけ、写しと記録 (reference.source.json) を書く
//   - --check: 写しと記録が、アプリのリポの今の入力と合うかを見る。サイトの中には何も書かない
//   - --check-mode: 記録に残す、古さの検査のしかた。output = 作り直した出力のバイトも比べる / inputs = 入力だけを比べる。
//     --check のときは記録の値を使う
//   - --work-dir: 途中の出力を置く場所 (既定は OS の一時フォルダ)。呼ぶたびに新しいフォルダを作り、消さない
//   - 終了コード: 0 = OK / 1 = 不合格 / 2 = 引数の誤り

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import {
	API_NAMES,
	findApiNames,
	findNames,
	MAX_LEN,
	nameHash,
	spacedName,
	TECH_NAMES,
} from '../../src/lib/name-guard.js'
import { isMain } from '../i18n/is-main.mjs'

// アプリのリポの中のパス
export const TOOL_REL = 'scripts/build-local-api-docs.mjs'
export const TOOL_FLAGS = ['--without-guide']
export const OPENAPI_REL = 'docs/local-api/openapi.json'
export const TEMPLATE_REL = 'docs/local-api/docs-template.hbs'
export const OPTIONS_REL = 'docs/local-api/redoc-options.json'
export const INTERNAL_WORDS_REL = 'docs/local-api/internal-words.json'
export const REDOCLY_PKG_REL = 'node_modules/@redocly/cli/package.json'
// このリポの中のパス
export const OUT_REL = 'docs/api/reference/index.html'
export const RECORD_REL = 'scripts/desktop-api/reference.source.json'

// 案内の原稿 (アプリのリポ) と写し (このリポ)。写しの名前はサイトの言語の名前 (page.lang)
export const GUIDES = [
	{ lang: 'ja', from: 'docs/local-api/guide/ja.md', to: '_includes/desktop-api/guide/ja.md' },
	{ lang: 'en', from: 'docs/local-api/guide/en.md', to: '_includes/desktop-api/guide/en.md' },
	{ lang: 'zh-tw', from: 'docs/local-api/guide/zh-TW.md', to: '_includes/desktop-api/guide/zh-tw.md' },
]
// 案内の節の id。原稿の `## ` の順で、_includes/desktop-api/guide.html と同じ。外から指されるので変えない
export const GUIDE_SECTION_IDS = [
	'about',
	'setup',
	'token-storage',
	'connect',
	'basic-flow',
	'long-jobs',
	'with-people',
	'errors',
	'unattended',
	'data',
	'troubleshooting',
]

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CHECK_MODES = ['output', 'inputs']
const API_PORT = '33376'
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`
// 生成の道具が入れ、アプリの側が見えなくしたリンクの行き先
const HIDDEN_LINK = 'https://redocly.com/redoc/'
const EXCERPT_MAX = 40
const MAX_BUFFER = 64 * 1024 * 1024
const USAGE =
	'使い方: node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> [--check] [--work-dir <フォルダ>] [--check-mode output|inputs]'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** 改行を LF にそろえて数える (checkout の改行の設定で値を変えない)。 */
const sha256Lf = (bytes) => sha256(Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1'))

const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim()

// ── HTML の読み取り ─────────────────────────────────────────────────────────

// 開きのタグの属性の値の中の `>` は、タグの終わりと数えない。中身は最初の閉じのタグまで。
const SCRIPT = /<script((?:[\s/](?:[^>"']|"[^"]*"|'[^']*')*)?)>([\s\S]*?)<\/script[\s/>]/gi
const HEAD = /<head(?:\s[^>]*)?>/i
const RESOURCE_TAG = /<(script|img|link)((?:[\s/](?:[^>"']|"[^"]*"|'[^']*')*)?)>/gi
const META_TAG = /<meta((?:[\s/](?:[^>"']|"[^"]*"|'[^']*')*)?)>/gi
// コメント・<style> と中身 (閉じのタグは含まない)・ほかの開きのタグ
const MARKUP_PIECE =
	/<!--[\s\S]*?-->|(<style(?:[\s/](?:[^>"']|"[^"]*"|'[^']*')*)?>)[\s\S]*?(?=<\/style[\s/>])|<[a-z][^\s>/]*(?:[\s/](?:[^>"']|"[^"]*"|'[^']*')*)?>/gi
const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g

/** 属性の名前 (小文字) → 値。値の無い属性は空の文字列。 */
function attributesOf(source) {
	const out = new Map()
	for (const [, name, dq, sq, bare] of source.matchAll(ATTRIBUTE)) {
		const key = name.toLowerCase()
		if (!out.has(key)) out.set(key, (dq ?? sq ?? bare ?? '').trim())
	}
	return out
}

/**
 * スクリプトの一覧と、スクリプトの中身を同じ長さの空白に替えた HTML (位置は元の HTML と同じ。開きのタグは残る)。
 * 検査も差し込みもこの 1 つを使う。
 */
function splitScripts(html) {
	const scripts = []
	const markup = html.replace(SCRIPT, (all, attrs, body) => {
		scripts.push({ attributes: attributesOf(attrs), body })
		const open = `<script${attrs}>`
		return open + ' '.repeat(body.length) + all.slice(open.length + body.length)
	})
	return { scripts, markup }
}

/**
 * API の名前の一覧を当てる範囲。部品が作るスタイルと class・id・style の値は、一覧の普通の語に当たるので除く。
 * 属性はタグの中だけで外す (見える文とコメントはそのまま残る)。
 */
const apiNameScope = (markup) =>
	markup.replace(MARKUP_PIECE, (piece, styleOpen) =>
		piece.startsWith('<!--')
			? piece
			: (styleOpen ?? piece).replace(ATTRIBUTE, (all, name, dq, sq, bare) => {
					const key = name.toLowerCase()
					const hidden = ['class', 'id', 'style'].includes(key) || (key === 'href' && (dq ?? sq ?? bare) === HIDDEN_LINK)
					return hidden ? '' : all
				}),
	)

const hasCspMeta = (markup) =>
	[...markup.matchAll(META_TAG)].some(
		([, attrs]) => attributesOf(attrs).get('http-equiv')?.toLowerCase() === 'content-security-policy',
	)

// ── 公開の前の検査 ──────────────────────────────────────────────────────────

const CJK = /[\u3040-\u30ff\u3400-\u9fff]+/g
const LOCALHOST = /localhost/gi
const REMOTE_URL = /^(?:https?:)?\/\//i
// 仕様書の本体のスクリプトが持つ仕様 (1 行の JSON)
const EMBEDDED_SPEC = /const __redoc_definition = (.*);$/gm

/** 仕様書に埋め込まれた仕様が、検査した仕様と同じ中身か。見つからない・読めないときは違うと数える。 */
function embedsSpec(scripts, openapi) {
	const found = scripts.flatMap(({ body }) => [...body.matchAll(EMBEDDED_SPEC)])
	if (found.length !== 1) return false
	try {
		return isDeepStrictEqual(JSON.parse(found[0][1]), openapi)
	} catch {
		return false
	}
}

/** 仕様の全部の鍵 (項目・型・経路・拡張の名前) と文字列の値を [文字列, JSON のパス, 鍵か] で辿る。 */
function* stringsOf(node, path = '') {
	if (typeof node === 'string') {
		yield [node, path || '/', false]
	} else if (node && typeof node === 'object') {
		for (const [key, value] of Object.entries(node)) {
			const at = `${path}/${key}`
			if (!Array.isArray(node)) yield [key, at, true]
			yield* stringsOf(value, at)
		}
	}
}

const lengthsOf = (words) => [...new Set(words.map((word) => word.length))].sort((a, b) => a - b)

/**
 * アプリのリポの語の一覧 (names) と、このリポのハッシュの一覧 (apiNames) の違い。同じなら null。
 * 文には件数だけを出す (語そのものは出さない)。
 * @param {{ words: string[], parts: string[] }} names
 * @param {{ words: string[], parts: string[], lengths: number[] }} apiNames
 * @returns {string | null}
 */
export function namesListProblem(names, apiNames) {
	let missing = 0
	let extra = 0
	for (const kind of ['words', 'parts']) {
		const wanted = new Set(names[kind].map(nameHash))
		const held = new Set(apiNames[kind])
		missing += [...wanted].filter((hash) => !held.has(hash)).length
		extra += [...held].filter((hash) => !wanted.has(hash)).length
	}
	const sameLengths = isDeepStrictEqual(lengthsOf(names.parts), apiNames.lengths)
	if (missing === 0 && extra === 0 && sameLengths) return null
	return `足りない ${missing} 件・余り ${extra} 件${sameLengths ? '' : '・長さの違い'}`
}

/**
 * 公開してよいかの検査。当たりの配列を返す (空 = 合格)。
 *
 * 範囲は 3 つ: HTML の全体・スクリプトの中身を除いた HTML・仕様の文字列。描画の部品の本体のコードが、漢字や
 * localhost の字面を文字列として持つので、読者の目に入る所 (先に描いた部分と仕様の文字列) だけで文を見る。
 * 出さない名前は、仕様の鍵 (項目・型・経路・拡張の名前) も見る。
 * 仕様は openapi で見るので、HTML に埋め込まれた仕様がそれと同じ中身である事も確かめる。
 * @returns {{ rule: string, where: string, excerpt: string }[]}
 */
export function scanReference({ html, openapi, techNames, apiNames }) {
	const findings = []
	const add = (rule, where, excerpt) =>
		findings.push({ rule, where, excerpt: oneLine(excerpt).slice(0, EXCERPT_MAX) })
	/** 同じ範囲の同じ規則は 1 件にまとめ、最初の当たりを抜き書きする。 */
	const forbid = (rule, where, text, pattern) => {
		const hits = text.match(pattern)
		if (hits) add(rule, `${where} (${hits.length} か所)`, hits[0])
	}

	forbid('internal-doc', 'HTML', html, /design\.md/g)
	forbid('ticket-id', 'HTML', html, /\bT-\d{3,}/g)
	if (!html.includes('@license')) add('license', 'HTML', '@license が無い')

	const { scripts, markup } = splitScripts(html)
	const outside = 'スクリプトの外の HTML'
	forbid('html-cjk', outside, markup, CJK)
	forbid('html-localhost', outside, markup, LOCALHOST)
	const htmlNames = new Set([...findNames(markup, techNames), ...findApiNames(apiNameScope(markup), apiNames)])
	for (const name of htmlNames) add('html-name', outside, name)
	for (const [tag, name, attrs] of markup.matchAll(RESOURCE_TAG)) {
		const url = attributesOf(attrs).get(name.toLowerCase() === 'link' ? 'href' : 'src') ?? ''
		if (REMOTE_URL.test(url)) add('external', outside, tag)
	}
	if (hasCspMeta(markup)) add('csp-exists', outside, 'CSP の meta が既に在る')

	if (!embedsSpec(scripts, openapi)) add('spec-embedded', 'HTML', `埋め込まれた仕様が ${OPENAPI_REL} と違う`)
	const servers = openapi?.servers
	if (!Array.isArray(servers) || JSON.stringify(servers) !== JSON.stringify([{ url: API_ORIGIN }])) {
		add('spec-servers', '/servers', JSON.stringify(servers) ?? 'servers が無い')
	}
	const namesByText = new Map()
	const namesIn = (text) => {
		if (!namesByText.has(text)) namesByText.set(text, [...findNames(text, techNames), ...findApiNames(text, apiNames)])
		return namesByText.get(text)
	}
	const namesByPath = new Map()
	for (const [text, path, isKey] of stringsOf(openapi)) {
		for (const name of namesIn(text)) {
			if (!namesByPath.has(path)) namesByPath.set(path, new Set())
			namesByPath.get(path).add(name)
		}
		if (isKey) continue
		forbid('spec-cjk', path, text, CJK)
		forbid('spec-host', path, text, /localhost|\[::1\]|0\.0\.0\.0/gi)
		forbid('spec-port', path, text, new RegExp(`127\\.0\\.0\\.1:(?!${API_PORT}(?!\\d))\\S*`, 'g'))
	}
	for (const [path, names] of namesByPath) for (const name of names) add('spec-name', path, name)
	return findings
}

// ── 案内の原稿 ──────────────────────────────────────────────────────────────

/**
 * 案内の Markdown を読む。
 * @param {string} text
 * @returns {{ headings: string[], subheadings: string[], blocks: string[], headingsInCode: number, tables: number }}
 *   コードの塊の外の `## ` の見出し・`### ` の見出し・塊の中身・塊の中の行頭の `## ` の数・表の数
 */
export function readGuide(text) {
	const guide = { headings: [], subheadings: [], blocks: [], headingsInCode: 0, tables: 0 }
	let block = null
	let inTable = false
	for (const line of text.split('\n')) {
		if (/^\s*```/.test(line)) {
			if (block) guide.blocks.push(block.join('\n'))
			block = block ? null : []
			inTable = false
		} else if (block) {
			block.push(line)
			if (line.startsWith('## ')) guide.headingsInCode += 1
		} else {
			if (line.startsWith('## ')) guide.headings.push(line.slice(3))
			if (line.startsWith('### ')) guide.subheadings.push(line.slice(4))
			const isRow = line.startsWith('|')
			if (isRow && !inTable) guide.tables += 1
			inTable = isRow
		}
	}
	return guide
}

/** トークンの値の形。値は base64url なので、記号の - と _ も含む。 */
export const TOKEN_VALUE = /dmd_[A-Za-z0-9_-]{8}/

const GUIDE_RULES = [
	['guide-newline', /\r/g],
	['guide-liquid', /\{\{|\{%/g],
	['guide-html', /<!--|<script/gi],
	['guide-unfinished', /（この節は/g],
	['internal-doc', /design\.md/g],
	['ticket-id', /\bT-\d{3,}/g],
	['guide-token', new RegExp(TOKEN_VALUE, 'g')],
	['guide-local-path', /(?<![A-Za-z])[A-Za-z]:[\\/]/g],
	['guide-private-host', /(?<![\d.])(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}(?![\d.]*\d)/g],
]

/**
 * 案内の原稿を公開してよいかの検査。返し方は scanReference と同じ。
 * @returns {{ rule: string, where: string, excerpt: string }[]}
 */
export function scanGuide({ text, where, techNames, apiNames }) {
	const findings = []
	const add = (rule, excerpt) => findings.push({ rule, where, excerpt: oneLine(excerpt).slice(0, EXCERPT_MAX) })
	for (const [rule, pattern] of GUIDE_RULES) {
		const hits = text.match(pattern)
		if (hits) add(rule, `${JSON.stringify(hits[0])} (${hits.length} か所)`)
	}
	const { headings, headingsInCode } = readGuide(text)
	if (headings.length !== GUIDE_SECTION_IDS.length) {
		add('guide-sections', `節が ${headings.length} 個 (正しくは ${GUIDE_SECTION_IDS.length} 個)`)
	}
	// 描く部品は、コードの塊の中かを見ずに節を切る
	if (headingsInCode > 0) add('guide-sections', `コードの塊の中に、行頭が ## の行が ${headingsInCode} 行`)
	for (const name of new Set([...findNames(text, techNames), ...findApiNames(text, apiNames)])) add('guide-name', name)
	return findings
}

// ── 目次のリンク ────────────────────────────────────────────────────────────

/**
 * スクリプトの外の <a href="/…"> を href="#/…" にする (ほかのバイトは変えない)。
 * 先に描いた目次は `/…` を指し、動き出した後に `#/…` へ変わる。サイトでは `/…` が別のページになるので、初めから `#/…` にする。
 */
export function rewriteMenuLinks(html) {
	const { markup } = splitScripts(html)
	let out = ''
	let last = 0
	for (const { 0: piece, index } of markup.matchAll(MARKUP_PIECE)) {
		if (!/^<a[\s/]/i.test(piece)) continue
		const fixed = piece.replace(ATTRIBUTE, (all, name, dq) =>
			name.toLowerCase() === 'href' && /^\/(?!\/)/.test(dq ?? '') ? all.replace('"', '"#') : all,
		)
		out += html.slice(last, index) + fixed
		last = index + piece.length
	}
	return out + html.slice(last)
}

// ── CSP の meta ─────────────────────────────────────────────────────────────

/** 最初の <head> の直後に、inline のスクリプトのハッシュだけを許す CSP の meta を 1 つ入れる。 */
export function injectCsp(html) {
	const { scripts, markup } = splitScripts(html)
	if (hasCspMeta(markup)) throw new Error('CSP の meta が既に在ります')
	const head = HEAD.exec(markup)
	if (!head) throw new Error('<head> がありません')

	const hashes = scripts
		.filter(({ attributes }) => !attributes.has('src'))
		.map(({ body }) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`)
	const policy = [
		"default-src 'none'",
		`script-src ${hashes.length ? hashes.join(' ') : "'none'"}`,
		"style-src 'unsafe-inline'",
		'img-src data:',
		'font-src data:',
		"connect-src 'none'",
		"base-uri 'none'",
		"form-action 'none'",
	].join('; ')
	const at = head.index + head[0].length
	return `${html.slice(0, at)}<meta http-equiv="Content-Security-Policy" content="${policy}">${html.slice(at)}`
}

// ── 生成と記録 ──────────────────────────────────────────────────────────────

/**
 * アプリのリポの生成の道具を呼んで outFile に作る。
 * 道具は、リンク越しのパスで起動すると何もせずに終了コード 0 で終わる。実パスで起動し、出力が在ることも確かめる。
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function generateReference({ desktopDir, outFile }) {
	let cwd
	try {
		cwd = realpathSync.native(desktopDir)
	} catch {
		return { ok: false, reason: `アプリのリポのフォルダがありません: ${desktopDir}` }
	}
	const output = resolve(outFile)
	if (existsSync(output)) return { ok: false, reason: `出力の場所に既にファイルがあります: ${output}` }
	mkdirSync(dirname(output), { recursive: true })

	const result = spawnSync(process.execPath, [join(cwd, TOOL_REL), ...TOOL_FLAGS, '--output', output], {
		cwd,
		env: { ...process.env, REDOCLY_TELEMETRY: 'off' },
		encoding: 'utf8',
		maxBuffer: MAX_BUFFER,
		windowsHide: true,
	})
	if (result.error) return { ok: false, reason: `生成の道具を起動できません: ${oneLine(result.error.message)}` }
	if (result.status !== 0) {
		const detail = oneLine(result.stderr).slice(-300)
		return { ok: false, reason: `生成の道具が失敗しました (終了コード ${result.status ?? result.signal}) ${detail}`.trim() }
	}
	if (!existsSync(output)) return { ok: false, reason: '生成の道具が、出力を書かずに終了コード 0 で終わりました' }
	return { ok: true }
}

/** UTF-8 として読む。壊れたバイトを黙って置き換えると、スクリプトのハッシュが合わなくなる。 */
const decodeUtf8 = (bytes) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)

/** workDir の下の、呼ぶたびに新しいフォルダに作る。失敗は例外。 */
function buildHtml(desktopDir, workDir) {
	const base = workDir ? resolve(workDir) : tmpdir()
	mkdirSync(base, { recursive: true })
	const outFile = join(mkdtempSync(join(base, 'desktop-api-')), 'reference.html')
	const made = generateReference({ desktopDir, outFile })
	if (!made.ok) throw new Error(made.reason)
	return decodeUtf8(readFileSync(outFile))
}

function readInput(desktopDir, rel) {
	try {
		return readFileSync(join(desktopDir, rel))
	} catch {
		throw new Error(`アプリのリポに ${rel} がありません`)
	}
}

/** 語の一覧を読む。入れても当たらない形の語が在れば例外 (文に語そのものを出さない)。 */
function readInternalWords(desktopDir) {
	const bytes = readInput(desktopDir, INTERNAL_WORDS_REL)
	let names
	try {
		names = JSON.parse(bytes.toString('utf8'))
	} catch {
		throw new Error(`${INTERNAL_WORDS_REL} を JSON として読めません`)
	}
	const usable = {
		words: (word) => word !== '' && word.length <= MAX_LEN && word === spacedName(word).toLowerCase(),
		parts: (part) => /^[\x21-\x7e]+$/.test(part) && part === part.toLowerCase(),
	}
	for (const [kind, isUsable] of Object.entries(usable)) {
		const list = names?.[kind]
		if (!Array.isArray(list) || list.length === 0 || !list.every((name) => typeof name === 'string')) {
			throw new Error(`${INTERNAL_WORDS_REL} の ${kind} が、空でない文字列の配列ではありません`)
		}
		const unusable = list.filter((name) => !isUsable(name)).length
		if (unusable > 0) throw new Error(`${INTERNAL_WORDS_REL} の ${kind} に、使えない形の語が ${unusable} 件あります`)
	}
	return { words: names.words, parts: names.parts }
}

/** 入力の中身と sha256、生成の道具の版。入力が欠けていれば例外。 */
function readInputs(desktopDir) {
	if (!existsSync(desktopDir)) throw new Error(`アプリのリポのフォルダがありません: ${desktopDir}`)
	const openapiBytes = readInput(desktopDir, OPENAPI_REL)
	let openapi
	try {
		openapi = JSON.parse(openapiBytes.toString('utf8'))
	} catch {
		throw new Error(`${OPENAPI_REL} を JSON として読めません`)
	}
	const pkgFile = join(desktopDir, REDOCLY_PKG_REL)
	return {
		openapi,
		internalWords: readInternalWords(desktopDir),
		generatorVersion: existsSync(pkgFile) ? (JSON.parse(readFileSync(pkgFile, 'utf8')).version ?? null) : null,
		sha256: {
			tool: sha256Lf(readInput(desktopDir, TOOL_REL)),
			openapi: sha256Lf(openapiBytes),
			template: sha256Lf(readInput(desktopDir, TEMPLATE_REL)),
			options: sha256Lf(readInput(desktopDir, OPTIONS_REL)),
		},
	}
}

function readDesktopRef(desktopDir) {
	const git = (...args) => {
		const result = spawnSync('git', ['rev-parse', ...args], { cwd: desktopDir, encoding: 'utf8', windowsHide: true })
		if (result.error || result.status !== 0) throw new Error('アプリのリポの git の commit を読めません')
		return result.stdout.trim()
	}
	const commit = git('HEAD')
	const branch = git('--abbrev-ref', 'HEAD')
	return { branch: branch === 'HEAD' ? null : branch, commit }
}

// ── 同期と古さの検査 ────────────────────────────────────────────────────────

/**
 * 作って、検査に通ったときだけ写しと記録を置く。通らなければサイトには何も書かない。
 * @returns {{ ok: true, record: object } | { ok: false, findings: object[], reason?: string }}
 */
export function syncReference({ from, siteRoot, workDir, checkMode = 'output', apiNames = API_NAMES }) {
	try {
		if (!CHECK_MODES.includes(checkMode)) throw new Error(`知らない check-mode です: ${checkMode}`)
		const inputs = readInputs(from)
		const guides = GUIDES.map((guide) => ({ ...guide, bytes: readInput(from, guide.from) }))
		const desktopRef = readDesktopRef(from)
		const html = buildHtml(from, workDir)
		const findings = scanReference({ html, openapi: inputs.openapi, techNames: TECH_NAMES, apiNames })
		for (const guide of guides) {
			findings.push(...scanGuide({ text: decodeUtf8(guide.bytes), where: guide.from, techNames: TECH_NAMES, apiNames }))
		}
		const listProblem = namesListProblem(inputs.internalWords, apiNames)
		if (listProblem) findings.push({ rule: 'names-list', where: INTERNAL_WORDS_REL, excerpt: listProblem })
		if (findings.length > 0) return { ok: false, findings }

		const bytes = Buffer.from(injectCsp(rewriteMenuLinks(html)), 'utf8')
		const record = {
			desktop_ref: desktopRef,
			tool: { path: TOOL_REL, args: TOOL_FLAGS, sha256: inputs.sha256.tool },
			generator_version: inputs.generatorVersion,
			openapi: {
				path: OPENAPI_REL,
				sha256: inputs.sha256.openapi,
				info_version: inputs.openapi.info?.version ?? null,
			},
			template: { path: TEMPLATE_REL, sha256: inputs.sha256.template },
			options: { path: OPTIONS_REL, sha256: inputs.sha256.options },
			output: { path: OUT_REL, sha256: sha256(bytes) },
			guides: guides.map((guide) => ({
				lang: guide.lang,
				path: guide.from,
				output: guide.to,
				sha256: sha256(guide.bytes),
			})),
			check_mode: checkMode,
		}
		const put = (rel, content) => {
			const file = join(siteRoot, rel)
			mkdirSync(dirname(file), { recursive: true })
			writeFileSync(file, content)
		}
		put(OUT_REL, bytes)
		for (const guide of guides) put(guide.to, guide.bytes)
		put(RECORD_REL, `${JSON.stringify(record, null, 2)}\n`)
		return { ok: true, record }
	} catch (error) {
		return { ok: false, findings: [], reason: oneLine(error.message) }
	}
}

/**
 * 写しと記録が、アプリのリポの今の入力と合うかを見る。サイトの中には何も書かない。
 * @returns {{ ok: boolean, problems: string[] }} problems は外れた物の全部 (1 つ 1 行)
 */
export function checkReference({ from, siteRoot, workDir, apiNames = API_NAMES }) {
	const problems = []
	/** 読めない物は理由を残して null。ほかの検査は続ける。 */
	const attempt = (read) => {
		try {
			return read()
		} catch (error) {
			problems.push(oneLine(error.message))
			return null
		}
	}
	const readSite = (rel) => {
		const file = join(siteRoot, rel)
		if (!existsSync(file)) throw new Error(`${rel} がありません`)
		return readFileSync(file)
	}

	const copy = attempt(() => readSite(OUT_REL))
	const record = attempt(() => {
		const text = readSite(RECORD_REL).toString('utf8')
		try {
			return Object(JSON.parse(text))
		} catch {
			throw new Error(`${RECORD_REL} を JSON として読めません`)
		}
	})
	if (record === null) return { ok: false, problems }

	const compare = (label, actual, expected) => {
		if (actual !== expected) problems.push(`${label} が記録と違います (今 ${actual} / 記録 ${expected ?? 'なし'})`)
	}
	if (copy) compare(`写し ${OUT_REL} の sha256`, sha256(copy), record.output?.sha256)
	const recordedGuides = Array.isArray(record.guides) ? record.guides : []
	for (const { lang, from: path, to } of GUIDES) {
		const recorded = recordedGuides.find((row) => row?.lang === lang && row.path === path && row.output === to)?.sha256
		const guideCopy = attempt(() => readSite(to))
		if (guideCopy) compare(`写し ${to} の sha256`, sha256(guideCopy), recorded)
		const original = attempt(() => readInput(from, path))
		if (original) compare(`原稿 ${path} の sha256`, sha256(original), recorded)
	}

	const inputs = attempt(() => readInputs(from))
	if (inputs) {
		compare(`${TOOL_REL} の sha256`, inputs.sha256.tool, record.tool?.sha256)
		compare(`${OPENAPI_REL} の sha256`, inputs.sha256.openapi, record.openapi?.sha256)
		compare(`${TEMPLATE_REL} の sha256`, inputs.sha256.template, record.template?.sha256)
		compare(`${OPTIONS_REL} の sha256`, inputs.sha256.options, record.options?.sha256)
		compare('生成の道具の版', inputs.generatorVersion, record.generator_version)
		const listProblem = namesListProblem(inputs.internalWords, apiNames)
		if (listProblem) problems.push(`${INTERNAL_WORDS_REL} が、このリポの一覧と違います: ${listProblem}`)
	}

	if (!CHECK_MODES.includes(record.check_mode)) {
		problems.push(`記録の check_mode が知らない値です: ${record.check_mode ?? 'なし'}`)
	} else if (record.check_mode === 'output' && inputs) {
		const rebuilt = attempt(() => injectCsp(rewriteMenuLinks(buildHtml(from, workDir))))
		if (rebuilt !== null) compare('作り直した出力の sha256', sha256(Buffer.from(rebuilt, 'utf8')), record.output?.sha256)
	}
	return { ok: problems.length === 0, problems }
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function parseArgs(argv) {
	const args = { check: false, checkMode: 'output' }
	const valueKeys = { '--from': 'from', '--work-dir': 'workDir', '--check-mode': 'checkMode' }
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i]
		if (arg === '--check') {
			args.check = true
		} else if (Object.hasOwn(valueKeys, arg)) {
			i += 1
			const value = argv[i]
			if (!value || value.startsWith('--')) return { error: `${arg} の値がありません` }
			args[valueKeys[arg]] = value
		} else {
			return { error: `知らない引数です: ${arg}` }
		}
	}
	if (!args.from) return { error: '--from がありません' }
	if (!CHECK_MODES.includes(args.checkMode)) return { error: `--check-mode の値が違います: ${args.checkMode}` }
	return args
}

function main(argv) {
	const args = parseArgs(argv)
	if (args.error) {
		console.error(`${args.error}\n${USAGE}`)
		return 2
	}
	const target = { from: args.from, siteRoot: DEFAULT_ROOT, workDir: args.workDir }

	if (args.check) {
		const { ok, problems } = checkReference(target)
		for (const problem of problems) console.error(`NG: ${problem}`)
		if (ok) console.log(`OK: ${OUT_REL} と案内の写し ${GUIDES.length} 本は今の入力と合っています`)
		return ok ? 0 : 1
	}

	const result = syncReference({ ...target, checkMode: args.checkMode })
	if (!result.ok) {
		if (result.reason) console.error(`NG: ${result.reason}`)
		for (const { rule, where, excerpt } of result.findings) console.error(`NG: [${rule}] ${where}: ${excerpt}`)
		return 1
	}
	console.log(
		`OK: ${OUT_REL} と案内の写し ${GUIDES.length} 本と ${RECORD_REL} を書きました (仕様書の sha256 ${result.record.output.sha256})`,
	)
	return 0
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2))
