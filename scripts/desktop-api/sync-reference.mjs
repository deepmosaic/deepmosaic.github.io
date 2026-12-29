#!/usr/bin/env node
// デスクトップ API の英語の仕様書 (docs/api/reference/index.html) を、アプリのリポの生成の道具で作って置く。
//
//   node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> [--work-dir <フォルダ>] [--check-mode output|inputs]
//   node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> --check [--work-dir <フォルダ>]
//
//   - 作る: 生成 → 公開の前の検査 → CSP の meta の差し込み、が全部通ったときだけ、写しと記録 (reference.source.json) を書く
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

import { findNames, TECH_NAMES } from '../../src/lib/name-guard.js'
import { isMain } from '../i18n/is-main.mjs'

// アプリのリポの中のパス
export const TOOL_REL = 'scripts/build-local-api-docs.mjs'
export const TOOL_FLAGS = ['--without-guide']
export const OPENAPI_REL = 'docs/local-api/openapi.json'
export const TEMPLATE_REL = 'docs/local-api/docs-template.hbs'
export const OPTIONS_REL = 'docs/local-api/redoc-options.json'
export const REDOCLY_PKG_REL = 'node_modules/@redocly/cli/package.json'
// このリポの中のパス
export const OUT_REL = 'docs/api/reference/index.html'
export const RECORD_REL = 'scripts/desktop-api/reference.source.json'

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CHECK_MODES = ['output', 'inputs']
const API_PORT = '33376'
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`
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

/** 仕様の全部の文字列の値を [値, JSON のパス, enum の配列の要素か] で辿る。 */
function* stringsOf(node, path = '', inEnum = false) {
	if (typeof node === 'string') {
		yield [node, path || '/', inEnum]
	} else if (node && typeof node === 'object') {
		const isEnum = Array.isArray(node) && path.endsWith('/enum')
		for (const [key, value] of Object.entries(node)) yield* stringsOf(value, `${path}/${key}`, isEnum)
	}
}

/**
 * 公開してよいかの検査。当たりの配列を返す (空 = 合格)。
 *
 * 範囲は 3 つ: HTML の全体・スクリプトの中身を除いた HTML・仕様の文字列。描画の部品の本体のコードが、漢字や
 * localhost の字面を文字列として持つので、読者の目に入る所 (先に描いた部分と仕様の文字列) だけで文を見る。
 * 仕様は openapi で見るので、HTML に埋め込まれた仕様がそれと同じ中身である事も確かめる。
 * @returns {{ rule: string, where: string, excerpt: string }[]}
 */
export function scanReference({ html, openapi, techNames }) {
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
	for (const name of findNames(markup, techNames)) add('html-name', outside, name)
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
	for (const [text, path, inEnum] of stringsOf(openapi)) {
		forbid('spec-cjk', path, text, CJK)
		forbid('spec-host', path, text, /localhost|\[::1\]|0\.0\.0\.0/gi)
		forbid('spec-port', path, text, new RegExp(`127\\.0\\.0\\.1:(?!${API_PORT}(?!\\d))\\S*`, 'g'))
		// enum の値は呼び手が送る値そのもの
		if (!inEnum) for (const name of findNames(text, techNames)) add('spec-name', path, name)
	}
	return findings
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
const readHtml = (file) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file))

/** workDir の下の、呼ぶたびに新しいフォルダに作る。失敗は例外。 */
function buildHtml(desktopDir, workDir) {
	const base = workDir ? resolve(workDir) : tmpdir()
	mkdirSync(base, { recursive: true })
	const outFile = join(mkdtempSync(join(base, 'desktop-api-')), 'reference.html')
	const made = generateReference({ desktopDir, outFile })
	if (!made.ok) throw new Error(made.reason)
	return readHtml(outFile)
}

function readInput(desktopDir, rel) {
	try {
		return readFileSync(join(desktopDir, rel))
	} catch {
		throw new Error(`アプリのリポに ${rel} がありません`)
	}
}

/** 入力の sha256 と redocly の版。入力が欠けていれば例外。 */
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
		redoclyVersion: existsSync(pkgFile) ? (JSON.parse(readFileSync(pkgFile, 'utf8')).version ?? null) : null,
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
export function syncReference({ from, siteRoot, workDir, checkMode = 'output' }) {
	try {
		if (!CHECK_MODES.includes(checkMode)) throw new Error(`知らない check-mode です: ${checkMode}`)
		const inputs = readInputs(from)
		const desktopRef = readDesktopRef(from)
		const html = buildHtml(from, workDir)
		const findings = scanReference({ html, openapi: inputs.openapi, techNames: TECH_NAMES })
		if (findings.length > 0) return { ok: false, findings }

		const bytes = Buffer.from(injectCsp(html), 'utf8')
		const record = {
			desktop_ref: desktopRef,
			tool: { path: TOOL_REL, args: TOOL_FLAGS, sha256: inputs.sha256.tool },
			redocly_version: inputs.redoclyVersion,
			openapi: {
				path: OPENAPI_REL,
				sha256: inputs.sha256.openapi,
				info_version: inputs.openapi.info?.version ?? null,
			},
			template: { path: TEMPLATE_REL, sha256: inputs.sha256.template },
			options: { path: OPTIONS_REL, sha256: inputs.sha256.options },
			output: { path: OUT_REL, sha256: sha256(bytes) },
			check_mode: checkMode,
		}
		const outFile = join(siteRoot, OUT_REL)
		const recordFile = join(siteRoot, RECORD_REL)
		mkdirSync(dirname(outFile), { recursive: true })
		mkdirSync(dirname(recordFile), { recursive: true })
		writeFileSync(outFile, bytes)
		writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`)
		return { ok: true, record }
	} catch (error) {
		return { ok: false, findings: [], reason: oneLine(error.message) }
	}
}

/**
 * 写しと記録が、アプリのリポの今の入力と合うかを見る。サイトの中には何も書かない。
 * @returns {{ ok: boolean, problems: string[] }} problems は外れた物の全部 (1 つ 1 行)
 */
export function checkReference({ from, siteRoot, workDir }) {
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

	const inputs = attempt(() => readInputs(from))
	if (inputs) {
		compare(`${TOOL_REL} の sha256`, inputs.sha256.tool, record.tool?.sha256)
		compare(`${OPENAPI_REL} の sha256`, inputs.sha256.openapi, record.openapi?.sha256)
		compare(`${TEMPLATE_REL} の sha256`, inputs.sha256.template, record.template?.sha256)
		compare(`${OPTIONS_REL} の sha256`, inputs.sha256.options, record.options?.sha256)
		compare('redocly の版', inputs.redoclyVersion, record.redocly_version)
	}

	if (!CHECK_MODES.includes(record.check_mode)) {
		problems.push(`記録の check_mode が知らない値です: ${record.check_mode ?? 'なし'}`)
	} else if (record.check_mode === 'output' && inputs) {
		const rebuilt = attempt(() => injectCsp(buildHtml(from, workDir)))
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
		if (ok) console.log(`OK: ${OUT_REL} は今の入力と合っています`)
		return ok ? 0 : 1
	}

	const result = syncReference({ ...target, checkMode: args.checkMode })
	if (!result.ok) {
		if (result.reason) console.error(`NG: ${result.reason}`)
		for (const { rule, where, excerpt } of result.findings) console.error(`NG: [${rule}] ${where}: ${excerpt}`)
		return 1
	}
	console.log(`OK: ${OUT_REL} と ${RECORD_REL} を書きました (sha256 ${result.record.output.sha256})`)
	return 0
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2))
