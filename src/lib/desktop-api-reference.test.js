// デスクトップ API の仕様書を作る道具 (scripts/desktop-api/sync-reference.mjs) の仕様テスト。
//
//   node --test src/lib/desktop-api-reference.test.js
//
//   - 一時フォルダに、作り物のアプリのリポ (生成の道具・仕様・雛形。git で 1 コミット) と、作り物のサイトの根を作る
//   - 引数・生成の呼び方・公開の前の検査・語の一覧の比べ・仕様書と案内の写しと記録・古さの検査・目次のリンクの直し・CSP の meta の差し込みを見る
//   - リポに置いた本物の写しと記録、写しに関わるビルド出力の検査 (scripts/i18n/checks/) も見る
//   - CLI の根は本物のサイトなので、CLI は止まる入力だけで起動する

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
	checkReference,
	generateReference,
	GUIDE_SECTION_IDS,
	GUIDES,
	injectCsp,
	INTERNAL_WORDS_REL,
	namesListProblem,
	OPENAPI_REL,
	OPTIONS_REL,
	OUT_REL,
	RECORD_REL,
	REDOCLY_PKG_REL,
	rewriteMenuLinks,
	scanReference,
	syncReference,
	TEMPLATE_REL,
	TOOL_FLAGS,
	TOOL_REL,
} from '../../scripts/desktop-api/sync-reference.mjs'
import { makeContext } from '../../scripts/i18n/check-site.mjs'
import checkCopyOutput from '../../scripts/i18n/checks/desktop-api.mjs'
import checkLang from '../../scripts/i18n/checks/ja-lang.mjs'
import checkComments, { isVerifiedGeneratedCopy, readCopyRecord } from '../../scripts/i18n/checks/public.mjs'
import { API_NAMES, findApiNames, findNames, nameHash, TECH_NAMES } from './name-guard.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'scripts', 'desktop-api', 'sync-reference.mjs')

const EXTRA_REL = 'fixture/extra.txt'
const MODE_REL = 'fixture/mode.txt'
const CALL_REL = 'fixture/last-call.json'

// ── 作り物のアプリのリポ ────────────────────────────────────────────────────

// 直接起動の判定は本物と同じ (リンク越しのパスで起動すると、何もせずに終了コード 0 で終わる)
const TOOL = `import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const args = process.argv.slice(2)
	const call = { args, cwd: process.cwd(), telemetry: process.env.REDOCLY_TELEMETRY ?? null }
	fs.writeFileSync(path.join(root, '${CALL_REL}'), JSON.stringify(call))
	const mode = read('${MODE_REL}').trim()
	if (mode === 'fail') {
		console.error('broken tool')
		process.exit(1)
	}
	if (mode !== 'silent') {
		const html = read('${TEMPLATE_REL}')
			.replace('{{SPEC}}', () => JSON.stringify(JSON.parse(read('${OPENAPI_REL}'))))
			.replace('{{EXTRA}}', () => read('${EXTRA_REL}'))
		const bytes = mode === 'broken-bytes' ? Buffer.concat([Buffer.from(html), Buffer.from([0xff])]) : html
		fs.writeFileSync(args[args.indexOf('--output') + 1], bytes)
	}
}
`

const SPEC = {
	openapi: '3.1.0',
	info: { title: 'Sample API', version: '1.2.3', description: 'Listens on http://127.0.0.1:33376 only.' },
	servers: [{ url: 'http://127.0.0.1:33376' }],
	paths: { '/v1/state': { get: { summary: 'Get the state', responses: { 200: { description: 'OK' } } } } },
	components: { schemas: { Kind: { type: 'string', description: 'The kind.', enum: ['fast', 'slow'] } } },
}

const INLINE_BODY = 'window.sample = "$& $1 $$";'
// 描画の部品の本体と同じ罠: 文字列の中の漢字・localhost・head・script
const MODULE_BODY =
	'/*! @license MIT */ const a = "漢", b = "http://localhost", c = "<head></head>", d = "<script><\\/script>";\nconst __redoc_definition = {{SPEC}};\n'
const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sample API</title>
</head>
<body>
<nav><a class="menu" href="/state">State</a></nav>
<p>{{EXTRA}}</p>
<script>${INLINE_BODY}</script>
<script type="module">${MODULE_BODY}</script>
</body>
</html>
`

// 作り物の出さない語と、同じ語のハッシュの一覧
const WORDS = { words: ['zorp', 'quib lam'], parts: ['frobnix'] }
const API = { words: WORDS.words.map(nameHash), parts: WORDS.parts.map(nameHash), lengths: [7], ignoreCase: true }

// 作り物の案内の原稿。コードの塊の中の `# ` の行は見出しと数えない
const guideText = (ids = GUIDE_SECTION_IDS) =>
	['# Guide', ...ids.map((id, i) => `## ${i + 1}. ${id}\n\n本文\n\n\`\`\`powershell\n# comment\nGet-Item\n\`\`\``)].join('\n\n') + '\n'
const GUIDE = guideText()
// 言語ごとに中身を変える (写しの取り違えを見つけるため)
const GUIDE_FILES = Object.fromEntries(GUIDES.map(({ lang, from }, i) => [from, i === 0 ? GUIDE : GUIDE.replace('# Guide', `# Guide ${lang}`)]))
const [{ from: GUIDE_FROM, to: GUIDE_TO }] = GUIDES

const specText = (spec) => `${JSON.stringify(spec, null, 2)}\n`
const FILES = {
	[TOOL_REL]: TOOL,
	[OPENAPI_REL]: specText(SPEC),
	[TEMPLATE_REL]: TEMPLATE,
	[OPTIONS_REL]: '{\n  "hideDownloadButtons": true\n}\n',
	[INTERNAL_WORDS_REL]: JSON.stringify(WORDS),
	[REDOCLY_PKG_REL]: '{"version":"2.88.0"}',
	...GUIDE_FILES,
	[EXTRA_REL]: 'Plain English text.',
	[MODE_REL]: 'ok',
}

function write(root, rel, content) {
	const file = join(root, rel)
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, content)
}
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')

function git(cwd, ...args) {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8' })
	assert.equal(r.status, 0, `git ${args.join(' ')}\n${r.stderr}`)
	return r.stdout.trim()
}

/** 一時フォルダに desktop (空白の在るパス)・site・work を用意して fn を呼ぶ。 */
function withFixture(fn) {
	const base = mkdtempSync(join(tmpdir(), 'desktop-api-test-'))
	try {
		const desktop = join(base, 'desk top')
		const site = join(base, 'site')
		const work = join(base, 'work')
		mkdirSync(site)
		for (const [rel, content] of Object.entries(FILES)) write(desktop, rel, content)
		git(desktop, 'init', '-q', '-b', 'main')
		git(desktop, 'config', 'core.autocrlf', 'false')
		git(desktop, 'add', '-A')
		git(desktop, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'app')
		return fn({ base, desktop, site, work, target: { from: desktop, siteRoot: site, workDir: work, apiNames: API } })
	} finally {
		rmSync(base, { recursive: true, force: true })
	}
}

/** フォルダの下の全部のファイルの { 相対パス: 中身 }。 */
function snapshot(root) {
	const out = {}
	for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile()) continue
		const file = join(entry.parentPath, entry.name)
		out[file.slice(root.length + 1)] = readFileSync(file, 'base64')
	}
	return out
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const synced = (target) => {
	const result = syncReference(target)
	assert.equal(result.ok, true, JSON.stringify(result))
	return result
}
const render = (template = TEMPLATE, extra = FILES[EXTRA_REL], spec = FILES[OPENAPI_REL]) =>
	template.replace('{{SPEC}}', () => JSON.stringify(JSON.parse(spec))).replace('{{EXTRA}}', () => extra)
/** 道具の出力 html から置かれるはずの写し。 */
const placed = (html) => injectCsp(html.replace('<a class="menu" href="/state">', '<a class="menu" href="#/state">'))
const scan = (html, openapi = SPEC, apiNames = API) => scanReference({ html, openapi, techNames: TECH_NAMES, apiNames })
const scanSpec = (spec) => scan(render(TEMPLATE, FILES[EXTRA_REL], specText(spec)), spec)
const rulesOf = (findings) => [...new Set(findings.map((f) => f.rule))].sort()
const withDescription = (description) => ({ ...SPEC, info: { ...SPEC.info, description } })

// ── CLI ─────────────────────────────────────────────────────────────────────

const runCli = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

test('A1 引数: 誤りは使い方を出して終了コード 2', () => {
	const cases = [
		['--from', 'x', '--unknown'],
		['--from'],
		['--from', '--check'],
		[],
		['--check'],
		['--from', 'x', '--work-dir'],
		['--from', 'x', '--check-mode'],
		['--from', 'x', '--check-mode', 'bytes'],
	]
	for (const args of cases) {
		const r = runCli(args)
		assert.equal(r.status, 2, `${args.join(' ')}\n${r.stdout}${r.stderr}`)
		assert.match(r.stderr, /使い方: /, args.join(' '))
	}
})

// ── 生成 ────────────────────────────────────────────────────────────────────

test('G1 呼び方: 案内なし・絶対パスの出力・送信を止める環境変数で、アプリのリポの実パスで起動する', () => {
	withFixture(({ desktop, base }) => {
		const outFile = join(base, 'new folder', 'out put.html')
		assert.deepEqual(generateReference({ desktopDir: desktop, outFile }), { ok: true })
		const call = JSON.parse(read(desktop, CALL_REL))
		assert.deepEqual(call.args, ['--without-guide', '--output', outFile])
		assert.ok(isAbsolute(call.args[2]))
		assert.equal(call.telemetry, 'off')
		assert.equal(realpathSync.native(call.cwd), realpathSync.native(desktop))
		assert.equal(readFileSync(outFile, 'utf8'), render())
	})
})

test('G1 出力の場所に既にファイルが在れば、道具を起動せずに失敗する', () => {
	withFixture(({ desktop, base }) => {
		const outFile = join(base, 'out.html')
		writeFileSync(outFile, 'old')
		assert.equal(generateReference({ desktopDir: desktop, outFile }).ok, false)
		assert.equal(existsSync(join(desktop, CALL_REL)), false)
		assert.equal(readFileSync(outFile, 'utf8'), 'old')
	})
})

test('G1 道具の失敗と、何も書かずに終了コード 0 で終わる道具は失敗 (前の回の出力を使わない)', () => {
	withFixture(({ desktop, site, target }) => {
		synced(target)
		const before = snapshot(site)
		for (const [mode, reason] of [
			['fail', /broken tool/],
			['silent', /終了コード 0/],
		]) {
			write(desktop, MODE_REL, mode)
			const result = syncReference(target)
			assert.equal(result.ok, false, mode)
			assert.match(result.reason, reason)
			assert.deepEqual(snapshot(site), before, mode)
		}
	})
})

test('G1 リンク越しのアプリのリポでも作れる', () => {
	withFixture(({ base, desktop, target }) => {
		const link = join(base, 'link')
		symlinkSync(desktop, link, 'junction')
		synced({ ...target, from: link })
		assert.equal(checkReference({ ...target, from: link }).ok, true)
	})
})

test('G1 アプリのリポのフォルダ・入力・git の commit が無ければ、何も書かずに失敗する', () => {
	withFixture(({ base, desktop, site, target }) => {
		const fails = (from, reason) => {
			const result = syncReference({ ...target, from })
			assert.equal(result.ok, false)
			assert.match(result.reason, reason)
			assert.deepEqual(snapshot(site), {})
		}
		fails(join(base, 'missing'), /フォルダがありません/)
		assert.equal(generateReference({ desktopDir: join(base, 'missing'), outFile: join(base, 'o.html') }).ok, false)

		for (const rel of [TOOL_REL, OPENAPI_REL, TEMPLATE_REL, OPTIONS_REL, INTERNAL_WORDS_REL, ...Object.keys(GUIDE_FILES)]) {
			rmSync(join(desktop, rel))
			fails(desktop, new RegExp(rel.replaceAll('.', '\\.')))
			write(desktop, rel, FILES[rel])
		}

		const noCommit = join(base, 'no-commit')
		for (const [rel, content] of Object.entries(FILES)) write(noCommit, rel, content)
		git(noCommit, 'init', '-q', '-b', 'main')
		fails(noCommit, /commit/)
	})
})

// ── 公開の前の検査 ──────────────────────────────────────────────────────────

test('S1 範囲: スクリプトの中身の漢字と localhost は数えず、本文に在れば当たる', () => {
	assert.deepEqual(scan(render()), [])
	assert.deepEqual(rulesOf(scan(render(TEMPLATE, '漢'))), ['html-cjk'])
	assert.deepEqual(rulesOf(scan(render(TEMPLATE, 'http://localhost'))), ['html-localhost'])
})

test('S1 範囲: 出さない名前は、仕様の説明でも enum の値でも当たる', () => {
	const inEnum = structuredClone(SPEC)
	inEnum.components.schemas.Kind.enum.push('FFmpeg')
	assert.deepEqual(scanSpec(inEnum), [{ rule: 'spec-name', where: '/components/schemas/Kind/enum/2', excerpt: 'FFmpeg' }])
	const hits = scanSpec(withDescription('Runs FFmpeg.'))
	assert.deepEqual(hits, [{ rule: 'spec-name', where: '/info/description', excerpt: 'FFmpeg' }])
})

test('S1 範囲: 出さない名前は、本文・属性・コメントに在っても当たる', () => {
	for (const extra of ['Runs FFmpeg.', '<b title="FFmpeg">x</b>', '<!-- FFmpeg -->']) {
		assert.deepEqual(rulesOf(scan(render(TEMPLATE, extra))), ['html-name'], extra)
	}
})

/** SPEC の写しを change で変えて検査する。 */
const scanChanged = (change) => {
	const spec = structuredClone(SPEC)
	change(spec, spec.components.schemas)
	return scanSpec(spec)
}

test('S2 仕様の名前: 項目・enum・型・経路・拡張・required・説明のどこに在っても、位置を出して当たる', () => {
	const cases = [
		['/components/schemas/Kind/properties/use_quib_lam', (_, s) => (s.Kind.properties = { use_quib_lam: { type: 'string' } })],
		['/components/schemas/Kind/enum/2', (_, s) => s.Kind.enum.push('zorp')],
		['/components/schemas/QuibLamName', (_, s) => (s.QuibLamName = { type: 'string' })],
		['/paths//v1/zorp/start', (spec) => (spec.paths['/v1/zorp/start'] = {})],
		['/x-dm-zorp', (spec) => (spec['x-dm-zorp'] = true)],
		['/components/schemas/Kind/required/0', (_, s) => (s.Kind.required = ['a_frobnix'])],
		['/info/description', (spec) => (spec.info.description = 'Runs Zorp.')],
	]
	for (const [where, change] of cases) {
		const findings = scanChanged(change)
		assert.deepEqual(findings.map((f) => [f.rule, f.where]), [['spec-name', where]], where)
	}
})

test('S2 仕様の名前: 同じ位置の鍵と値の同じ名前は 1 件にまとめ、仮名・ホスト・ポートは鍵では見ない', () => {
	assert.equal(scanChanged((spec) => (spec.info.zorp = 'zorp')).length, 1)
	assert.deepEqual(scanChanged((spec) => (spec.info['x-あ-localhost-127.0.0.1:1'] = true)), [])
})

test('S2 本物の一覧でも、作り物の元の仕様には当たらない', () => {
	assert.deepEqual(scan(render(), SPEC, API_NAMES), [])
})

test('S2 HTML の名前: 見える文・属性・meta・コメントは当たり、スタイルと class・id・style の値は当たらない', () => {
	for (const extra of [
		'Runs zorp.',
		'Set id=zorp here',
		'<b title="zorp">x</b>',
		'<b title="a id=zorp">x</b>',
		'<b data-id="zorp">x</b>',
		'<meta name="dm-zorp" content="1">',
		'<!-- zorp -->',
		'<!-- <style> --> zorp <style></style>',
		'<style>.a{}</style> zorp <style>.b{}</style>',
	]) {
		assert.deepEqual(rulesOf(scan(render(TEMPLATE, extra))), ['html-name'], extra)
	}
	for (const extra of [
		'<style>.zorp{}</style>',
		'<STYLE data-a="1 > 0">.zorp{}</STYLE>',
		'<b class="zorp" id="zorp" style="--zorp:1">x</b>',
		"<b class='zorp' id='zorp' style='--zorp:1'>x</b>",
		'<b CLASS = zorp id=zorp style=zorp>x</b>',
	]) {
		assert.deepEqual(scan(render(TEMPLATE, extra)), [], extra)
	}
})

test('S2 HTML の名前: 除くリンクは、行き先が完全に一致する物だけ', () => {
	const names = { words: [], parts: [nameHash('redocly')], lengths: [7], ignoreCase: true }
	const rules = (href) => rulesOf(scan(render(TEMPLATE, `<a href="${href}">x</a>`), SPEC, names))
	assert.deepEqual(rules('https://redocly.com/redoc/'), [])
	for (const href of ['https://redocly.com/redoc', 'https://redocly.com/redoc/x', 'http://redocly.com/redoc/']) {
		assert.deepEqual(rules(href), ['html-name'], href)
	}
})

test('S1 抜き書きは 40 文字まで', () => {
	const [hit] = scan(render(TEMPLATE, 'あ'.repeat(100)))
	assert.equal(hit.excerpt, 'あ'.repeat(40))
})

test('S1 外を読む要素: 引用符なし・大文字・属性の値の中の > でも当たり、同じ文書の中と data: は当たらない', () => {
	for (const tag of [
		'<img alt="a > b" src="//x.example/a.png">',
		'<IMG SRC=https://x.example/a.png>',
		"<link rel='icon' href='http://x.example/i.ico'>",
	]) {
		assert.deepEqual(rulesOf(scan(render(TEMPLATE, tag))), ['external'], tag)
	}
	const inside = '<img src="data:,"><link href="#a"><a href="https://x.example/">x</a><img data-src="//x" src="data:,">'
	assert.deepEqual(scan(render(TEMPLATE, inside)), [])
})

// ── 同期 ────────────────────────────────────────────────────────────────────

test('R1 置き場: 公開の URL になるパスと、アプリのリポの中のパスは決めた値', () => {
	assert.equal(OUT_REL, 'docs/api/reference/index.html')
	assert.equal(RECORD_REL, 'scripts/desktop-api/reference.source.json')
	assert.deepEqual(TOOL_FLAGS, ['--without-guide'])
	assert.deepEqual(
		[TOOL_REL, OPENAPI_REL, TEMPLATE_REL, OPTIONS_REL, INTERNAL_WORDS_REL, REDOCLY_PKG_REL],
		[
			'scripts/build-local-api-docs.mjs',
			'docs/local-api/openapi.json',
			'docs/local-api/docs-template.hbs',
			'docs/local-api/redoc-options.json',
			'docs/local-api/internal-words.json',
			'node_modules/@redocly/cli/package.json',
		],
	)
	assert.deepEqual(GUIDES, [
		{ lang: 'ja', from: 'docs/local-api/guide/ja.md', to: '_includes/desktop-api/guide/ja.md' },
		{ lang: 'en', from: 'docs/local-api/guide/en.md', to: '_includes/desktop-api/guide/en.md' },
		{ lang: 'zh-tw', from: 'docs/local-api/guide/zh-TW.md', to: '_includes/desktop-api/guide/zh-tw.md' },
	])
})

test('R1 作って置く: 写しは道具の出力の目次のリンクを直して meta を差し込んだ物で、記録に全部の欄が在る', () => {
	withFixture(({ base, desktop, site, target }) => {
		synced(target)
		const copy = readFileSync(join(site, OUT_REL))
		assert.equal(copy.toString('utf8'), placed(render()))
		for (const { from, to } of GUIDES) assert.equal(read(site, to), GUIDE_FILES[from])

		const text = read(site, RECORD_REL)
		const commit = git(desktop, 'rev-parse', 'HEAD')
		assert.match(commit, /^[0-9a-f]{40}$/)
		const record = {
			desktop_ref: { branch: 'main', commit },
			tool: { path: TOOL_REL, args: ['--without-guide'], sha256: sha256(TOOL) },
			generator_version: '2.88.0',
			openapi: { path: OPENAPI_REL, sha256: sha256(FILES[OPENAPI_REL]), info_version: '1.2.3' },
			template: { path: TEMPLATE_REL, sha256: sha256(TEMPLATE) },
			options: { path: OPTIONS_REL, sha256: sha256(FILES[OPTIONS_REL]) },
			output: { path: OUT_REL, sha256: sha256(copy) },
			guides: GUIDES.map(({ lang, from, to }) => ({ lang, path: from, output: to, sha256: sha256(GUIDE_FILES[from]) })),
			check_mode: 'output',
		}
		assert.equal(text, `${JSON.stringify(record, null, 2)}\n`)
		for (const path of [base, base.replaceAll('\\', '/'), JSON.stringify(base).slice(1, -1)]) {
			assert.ok(!text.includes(path), path)
		}
	})
})

test('R1 切り離された HEAD では branch が null、生成の道具の版が読めなければ null', () => {
	withFixture(({ desktop, target }) => {
		git(desktop, 'checkout', '-q', '--detach')
		rmSync(join(desktop, REDOCLY_PKG_REL))
		const { record } = synced(target)
		assert.equal(record.desktop_ref.branch, null)
		assert.equal(record.generator_version, null)
		assert.equal(checkReference(target).ok, true)
	})
})

const HOLES = [
	['本文の仮名', 'html-cjk', { [EXTRA_REL]: 'あ' }],
	['内部の文書の名前', 'internal-doc', { [EXTRA_REL]: 'See design.md' }],
	['チケットの番号の形', 'ticket-id', { [EXTRA_REL]: `See ${'T-'}4151` }],
	['桁の違うチケットの番号の形', 'ticket-id', { [EXTRA_REL]: `See ${'T-'}301 and ${'T-'}10001` }],
	['本文の出さない名前', 'html-name', { [EXTRA_REL]: 'Runs FFmpeg.' }],
	['外のスクリプト', 'external', { [EXTRA_REL]: '<script src="https://cdn.example/x.js"></script>' }],
	['外のスタイル', 'external', { [EXTRA_REL]: '<link href="//x/y.css">' }],
	['@license が無い', 'license', { [TEMPLATE_REL]: TEMPLATE.replace('@license', '') }],
	[
		'CSP の meta が既に在る',
		'csp-exists',
		{ [TEMPLATE_REL]: TEMPLATE.replace('<title>', '<meta http-equiv="Content-Security-Policy" content="x"><title>') },
	],
	['servers の URL', 'spec-servers', { [OPENAPI_REL]: specText({ ...SPEC, servers: [{ url: 'http://127.0.0.1:12345' }] }) }],
	['servers の 2 つ目', 'spec-servers', { [OPENAPI_REL]: specText({ ...SPEC, servers: [...SPEC.servers, { url: 'https://x.example' }] }) }],
	[
		'埋め込みだけが違う',
		'spec-embedded',
		{ [TEMPLATE_REL]: TEMPLATE.replace('{{SPEC}}', () => JSON.stringify(withDescription('Runs FFmpeg.'))) },
	],
	['埋め込みが見つからない', 'spec-embedded', { [TEMPLATE_REL]: TEMPLATE.replace('__redoc_definition', 'renamed') }],
	['説明文の別のポート', 'spec-port', { [OPENAPI_REL]: specText(withDescription('Use 127.0.0.1:333760.')) }],
	['説明文の localhost', 'spec-host', { [OPENAPI_REL]: specText(withDescription('Use localhost.')) }],
	['説明文の [::1]', 'spec-host', { [OPENAPI_REL]: specText(withDescription('Use [::1].')) }],
	['説明文の 0.0.0.0', 'spec-host', { [OPENAPI_REL]: specText(withDescription('Use 0.0.0.0.')) }],
	['説明文の出さない名前', 'spec-name', { [OPENAPI_REL]: specText(withDescription('Runs FFmpeg.')) }],
	[
		'語の一覧だけに在る項目の名前',
		'spec-name',
		{ [OPENAPI_REL]: specText({ ...SPEC, components: { schemas: { Kind: { properties: { use_quib_lam: { type: 'string' } } } } } }) },
	],
	['説明文の漢字', 'spec-cjk',{ [OPENAPI_REL]: specText(withDescription('漢')) }],
	['案内の CRLF', 'guide-newline', { [GUIDE_FROM]: GUIDE.replace('本文\n', '本文\r\n') }],
	['案内の Liquid', 'guide-liquid', { [GUIDE_FROM]: `${GUIDE}{{ x }}\n` }],
	['案内の HTML コメント', 'guide-html', { [GUIDE_FROM]: `${GUIDE}<!-- x -->\n` }],
	['案内の未記入の印', 'guide-unfinished', { [GUIDE_FROM]: `${GUIDE}（この節は準備中です）\n` }],
	['案内の内部の文書の名前', 'internal-doc', { [GUIDE_FROM]: `${GUIDE}design.md\n` }],
	['案内のチケットの番号の形', 'ticket-id', { [GUIDE_FROM]: `${GUIDE}${'T-'}4151\n` }],
	['案内の節が 10 個', 'guide-sections', { [GUIDE_FROM]: guideText(GUIDE_SECTION_IDS.slice(1)) }],
	['案内のコードの塊の中の節の見出しの形', 'guide-sections', { [GUIDE_FROM]: GUIDE.replace('# comment', '## comment') }],
	['案内の出さない名前', 'guide-name', { [GUIDE_FROM]: `${GUIDE}FFmpeg\n` }],
	['案内の、語の一覧だけに在る名前', 'guide-name', { [GUIDE_FROM]: `${GUIDE}zorp\n` }],
	['案内のトークンの値', 'guide-token', { [GUIDE_FROM]: `${GUIDE}dmd_${'a-_1'.repeat(2)}\n` }],
	['案内の PC のパス (\\)', 'guide-local-path', { [GUIDE_FROM]: `${GUIDE}${'C:'}\\Users\\x\n` }],
	['案内の PC のパス (/)', 'guide-local-path', { [GUIDE_FROM]: `${GUIDE}${'d:'}/x\n` }],
	['最後の言語の案内の出さない名前', 'guide-name', { [GUIDES.at(-1).from]: `${GUIDE}FFmpeg\n` }],
	...['10.0.0.1', '172.16.0.1', '192.168.0.1'].map((host) => [`案内の社内の宛先 ${host}`, 'guide-private-host', { [GUIDE_FROM]: `${GUIDE}http://${host}/\n` }]),
]

test('R2 止める: 穴が 1 つでも在れば、写しも記録も前のまま', () => {
	withFixture(({ desktop, site, target }) => {
		write(site, OUT_REL, 'previous copy')
		for (const { to } of GUIDES) write(site, to, 'previous guide')
		write(site, RECORD_REL, 'previous record')
		const before = snapshot(site)
		for (const [name, rule, files] of HOLES) {
			for (const [rel, content] of Object.entries(files)) write(desktop, rel, content)
			const result = syncReference(target)
			assert.equal(result.ok, false, name)
			// servers の別のポートは、文字列としてのポートの規則にも当たる
			const expected = name === 'servers の URL' ? ['spec-port', 'spec-servers'] : [rule]
			assert.deepEqual(rulesOf(result.findings), expected, name)
			assert.deepEqual(snapshot(site), before, name)
			for (const rel of Object.keys(files)) write(desktop, rel, FILES[rel])
		}
		synced(target)
	})
})

test('R2 文字: UTF-8 として壊れた出力は止め、先頭の BOM は落とさずに写す', () => {
	withFixture(({ desktop, site, target }) => {
		write(desktop, MODE_REL, 'broken-bytes')
		const result = syncReference(target)
		assert.equal(result.ok, false)
		assert.ok(result.reason)
		assert.deepEqual(snapshot(site), {})

		write(desktop, MODE_REL, 'ok')
		const template = `\ufeff${TEMPLATE}`
		write(desktop, TEMPLATE_REL, template)
		synced(target)
		assert.equal(read(site, OUT_REL), placed(render(template)))
	})
})

test('R2 CLI: 当たりを 1 行ずつ出して終了コード 1、サイトの写しと記録は変わらない', () => {
	withFixture(({ desktop, work }) => {
		const bytes = () => [OUT_REL, ...GUIDES.map(({ to }) => to), RECORD_REL].map((rel) => (existsSync(join(ROOT, rel)) ? sha256(readFileSync(join(ROOT, rel))) : null))
		const before = bytes()
		write(desktop, EXTRA_REL, 'あ')
		const r = runCli(['--from', desktop, '--work-dir', work])
		assert.equal(r.status, 1, r.stdout + r.stderr)
		const lines = r.stderr.trim().split('\n')
		// CLI は本物の一覧を使うので、作り物の一覧とは必ず違う
		assert.equal(lines.length, 2, r.stderr)
		assert.match(r.stderr, /\[html-cjk\].*あ/)
		assert.match(r.stderr, /\[names-list\] docs\/local-api\/internal-words\.json: 足りない 3 件/)
		assert.deepEqual(bytes(), before)
	})
})

// ── 古さの検査 ──────────────────────────────────────────────────────────────

test('R3 同期の直後は合格し、検査はサイトの中を変えない', () => {
	withFixture(({ site, target }) => {
		synced(target)
		const before = snapshot(site)
		assert.deepEqual(checkReference(target), { ok: true, problems: [] })
		assert.deepEqual(snapshot(site), before)
	})
})

test('R3 写しか入力のどれが変わっても不合格で、外れた物が出る', () => {
	for (const checkMode of ['output', 'inputs']) {
		withFixture(({ desktop, site, target }) => {
			synced({ ...target, checkMode })
			const cases = [
				[site, OUT_REL, `${read(site, OUT_REL)} `],
				[desktop, OPENAPI_REL, specText(withDescription('Changed.'))],
				[desktop, TOOL_REL, `${TOOL}// changed\n`],
				[desktop, TEMPLATE_REL, TEMPLATE.replace('Sample API', 'Changed')],
				[desktop, OPTIONS_REL, '{}\n'],
				[desktop, REDOCLY_PKG_REL, '{"version":"2.89.0"}'],
				...GUIDES.flatMap(({ from, to }) => [
					[site, to, `${GUIDE_FILES[from]} `],
					[desktop, from, `${GUIDE_FILES[from]} `],
				]),
			]
			for (const [root, rel, changed] of cases) {
				const original = read(root, rel)
				write(root, rel, changed)
				const { ok, problems } = checkReference(target)
				assert.equal(ok, false, rel)
				const label = rel === REDOCLY_PKG_REL ? '生成の道具の版' : rel
				assert.ok(problems.some((p) => p.includes(label)), `${rel}: ${problems.join('\n')}`)
				write(root, rel, original)
			}
			assert.equal(checkReference(target).ok, true)
		})
	}
})

test('R3 出力だけが変わったときは、output の記録なら不合格、inputs の記録なら合格', () => {
	withFixture(({ desktop, target }) => {
		for (const [checkMode, ok] of [
			['output', false],
			['inputs', true],
		]) {
			write(desktop, EXTRA_REL, 'before')
			synced({ ...target, checkMode })
			write(desktop, EXTRA_REL, 'after')
			const result = checkReference(target)
			assert.equal(result.ok, ok, checkMode)
			if (!ok) assert.match(result.problems.join('\n'), /作り直した出力/)
		}
	})
})

test('R3 入力の改行が CRLF に変わっただけなら合格のまま', () => {
	withFixture(({ desktop, target }) => {
		synced({ ...target, checkMode: 'inputs' })
		for (const rel of [TOOL_REL, OPENAPI_REL, TEMPLATE_REL, OPTIONS_REL]) {
			write(desktop, rel, FILES[rel].replaceAll('\n', '\r\n'))
		}
		assert.deepEqual(checkReference(target), { ok: true, problems: [] })
	})
})

test('R3 写しか記録が無い・記録が読めない・アプリのリポが無いときは、理由を出して不合格', () => {
	withFixture(({ base, site, target }) => {
		synced(target)
		const record = read(site, RECORD_REL)
		const fails = (reason, args = target) => {
			const { ok, problems } = checkReference(args)
			assert.equal(ok, false)
			assert.match(problems.join('\n'), reason)
		}
		fails(/フォルダがありません/, { ...target, from: join(base, 'missing') })
		for (const broken of ['{', 'null', '{}']) {
			write(site, RECORD_REL, broken)
			fails(/記録|JSON/)
		}
		rmSync(join(site, RECORD_REL))
		fails(/reference\.source\.json がありません/)
		write(site, RECORD_REL, record)
		rmSync(join(site, OUT_REL))
		fails(/index\.html がありません/)
	})
})

test('R3 案内: 写しが無い・記録に案内の行が無いときも不合格', () => {
	withFixture(({ site, target }) => {
		const { record } = synced(target)
		rmSync(join(site, GUIDE_TO))
		assert.deepEqual(checkReference(target).problems, [`${GUIDE_TO} がありません`])
		write(site, GUIDE_TO, GUIDE)
		for (const guides of [undefined, [], record.guides.slice(0, -1), [{ ...record.guides[0], lang: 'xx' }]]) {
			write(site, RECORD_REL, JSON.stringify({ ...record, guides }))
			const { ok, problems } = checkReference(target)
			assert.equal(ok, false)
			assert.match(problems.join('\n'), /記録 なし/)
		}
	})
})

// ── 語の一覧 ────────────────────────────────────────────────────────────────

test('N1 一覧の比べ: 同じなら null、違えば件数と長さの違いを返す', () => {
	assert.equal(namesListProblem(WORDS, API), null)
	assert.equal(namesListProblem({ words: [...WORDS.words].reverse(), parts: WORDS.parts }, API), null)
	assert.equal(namesListProblem({ ...WORDS, words: ['zorp', 'plimsy'] }, API), '足りない 1 件・余り 1 件')
	assert.equal(namesListProblem({ words: WORDS.parts, parts: WORDS.words }, API), '足りない 3 件・余り 3 件・長さの違い')
	assert.equal(namesListProblem(WORDS, { ...API, lengths: [6, 7] }), '足りない 0 件・余り 0 件・長さの違い')
})

test('N1 一覧が違う・使えないときは、作る時も --check も不合格で、語そのものを出さない', () => {
	withFixture(({ desktop, site, target }) => {
		synced(target)
		const before = snapshot(site)
		const withWord = (word) => ({ ...WORDS, words: [...WORDS.words, word] })
		const withPart = (part) => ({ ...WORDS, parts: [...WORDS.parts, part] })
		const cases = [
			['1 語足す', withWord('plimsy'), /足りない 1 件・余り 0 件$/],
			['1 語減らす', { ...WORDS, words: ['zorp'] }, /足りない 0 件・余り 1 件$/],
			['長さの違う語', withPart('plimsyplim'), /足りない 1 件・余り 0 件・長さの違い$/],
			['語に大文字', withWord('Plimsy'), /使えない形/],
			['語に記号', withWord('plim_sy'), /使えない形/],
			['語の前に空白', withWord(' plimsy'), /使えない形/],
			['長すぎる語', withWord('plimsy'.repeat(6)), /使えない形/],
			['空の語', withWord(''), /使えない形/],
			['部分に大文字', withPart('Plimsy'), /使えない形/],
			['部分に空白', withPart('plim sy'), /使えない形/],
			['部分に ASCII でない文字', withPart('plimsyé'), /使えない形/],
			['空の部分', withPart(''), /使えない形/],
			['文字列でない', withWord(1), /文字列の配列/],
			['空の一覧', { ...WORDS, parts: [] }, /文字列の配列/],
			['欄が無い', { words: WORDS.words }, /文字列の配列/],
			['null', null, /文字列の配列/],
			['壊れた JSON', '{"words":["plimsy"', /JSON/],
			['ファイルが無い', undefined, /がありません/],
		]
		for (const [name, content, reason] of cases) {
			if (content === undefined) rmSync(join(desktop, INTERNAL_WORDS_REL))
			else write(desktop, INTERNAL_WORDS_REL, typeof content === 'string' ? content : JSON.stringify(content))

			const made = syncReference(target)
			assert.equal(made.ok, false, name)
			assert.match(made.reason ?? made.findings.map((f) => f.excerpt).join('\n'), reason, name)
			const checked = checkReference(target)
			assert.equal(checked.ok, false, name)
			assert.equal(checked.problems.length, 1, name)
			assert.match(checked.problems[0], reason, name)
			assert.ok(checked.problems[0].includes(INTERNAL_WORDS_REL), name)
			assert.doesNotMatch(JSON.stringify([made, checked]), /plim|zorp|quib|frobnix/i, name)
			assert.deepEqual(snapshot(site), before, name)
		}
	})
})

test('N1 一覧の違いは、ほかの当たりと一緒に出る', () => {
	withFixture(({ desktop, site, target }) => {
		write(desktop, INTERNAL_WORDS_REL, JSON.stringify({ ...WORDS, words: ['zorp'] }))
		write(desktop, EXTRA_REL, 'あ')
		assert.deepEqual(rulesOf(syncReference(target).findings), ['html-cjk', 'names-list'])
		assert.deepEqual(snapshot(site), {})
	})
})

// ── CSP の meta ─────────────────────────────────────────────────────────────

const META = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g
const policyOf = (html) => {
	const metas = [...html.matchAll(META)]
	assert.equal(metas.length, 1)
	return metas[0][1]
}
const hashOf = (body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`
const hashesIn = (html) => (policyOf(html).match(/'sha256-[^']+'/g) ?? []).sort()

test('C1 位置: meta は最初の <head> の直後に 1 つだけ入り、ほかのバイトは元のまま', () => {
	const html = render()
	const out = injectCsp(html)
	const [meta] = out.match(META)
	assert.equal(out.indexOf(meta), html.indexOf('<head>') + '<head>'.length)
	assert.equal(out.replace(meta, () => ''), html)
})

test('C2 ハッシュ: src の無いスクリプトの中身と過不足なく一致する', () => {
	const moduleBody = MODULE_BODY.replace('{{SPEC}}', () => JSON.stringify(SPEC))
	assert.deepEqual(hashesIn(injectCsp(render())), [hashOf(INLINE_BODY), hashOf(moduleBody)].sort())

	const more = render(TEMPLATE, '<script></script><script src="x.js">ignored</script><script data-a="1 > 0">b()</script>')
	assert.deepEqual(hashesIn(injectCsp(more)), [INLINE_BODY, moduleBody, '', 'b()'].map(hashOf).sort())
})

test('C3 方針の形: 既定は全部止め、許すのはハッシュ・inline のスタイル・data: だけ', () => {
	const policy = policyOf(injectCsp(render()))
	const directives = policy.split('; ')
	assert.equal(directives[0], "default-src 'none'")
	for (const directive of [
		"style-src 'unsafe-inline'",
		'img-src data:',
		'font-src data:',
		"connect-src 'none'",
		"base-uri 'none'",
		"form-action 'none'",
	]) {
		assert.ok(directives.includes(directive), directive)
	}
	for (const word of ["'unsafe-eval'", 'http', '*', 'frame-ancestors']) assert.ok(!policy.includes(word), word)
	assert.match(policyOf(injectCsp('<html><head></head><body></body></html>')), /script-src 'none';/)
})

test('C4 壊れた入力: <head> が無い・既に CSP の meta が在る HTML では例外', () => {
	assert.throws(() => injectCsp('<html><body></body></html>'), /<head>/)
	assert.throws(() => injectCsp('<html><header></header><script>"<head></head>"</script></html>'), /<head>/)
	assert.throws(() => injectCsp(injectCsp(render())), /CSP/)
	assert.throws(() => injectCsp("<head><META content='x' HTTP-EQUIV=content-security-policy></head>"), /CSP/)
})

// ── 目次のリンク ────────────────────────────────────────────────────────────

test('M1 リンクの直し: スクリプトの外の <a href="/…"> だけを #/… にし、ほかのバイトは変えない', () => {
	const page = (root, item) => `<html><head><link href="data:,"></head><body>
<a href="${root}">x</a><a class="x" href="${item}">x</a>
<a href="https://example.com/">x</a><a href="//x/y">x</a><a href="#/z">x</a><a title=' href="/t"' data-href="/d" href="#a">x</a>
<b href="/b">x</b> href="/text"
<script>const a = '<a href="/queue">', b = "$&"</script>
</body></html>`
	const before = page('/', '/detections')
	const after = rewriteMenuLinks(before)
	assert.equal(after, page('#/', '#/detections'))
	assert.equal(rewriteMenuLinks(after), after)
	assert.deepEqual(hashesIn(injectCsp(after)), hashesIn(injectCsp(before)))
})

// ── ビルド出力の検査 ────────────────────────────────────────────────────────

/** 一時フォルダに、記録 (null なら無し) を持つ根と、pages (相対パス → 中身) の _site を作り、検査に渡す ctx で fn を呼ぶ。 */
function withSite({ record = null, pages }, fn) {
	const root = mkdtempSync(join(tmpdir(), 'desktop-api-site-'))
	try {
		const siteDir = join(root, '_site')
		mkdirSync(siteDir)
		for (const [rel, content] of Object.entries(pages)) write(siteDir, rel, content)
		if (record) write(root, RECORD_REL, JSON.stringify(record))
		return fn(makeContext(siteDir, root))
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}

test('L1 言語: 仕様書だけは en、案内は ja', () => {
	const errors = (rel, lang) => withSite({ pages: { [rel]: `<html lang="${lang}"></html>` } }, checkLang)
	assert.deepEqual(errors(OUT_REL, 'en'), [])
	assert.equal(errors(OUT_REL, 'ja').length, 1)
	assert.deepEqual(errors('docs/api/index.html', 'ja'), [])
	assert.equal(errors('docs/api/index.html', 'en').length, 1)
})

const COMMENTED = '<html lang="en"><body><!-- x --></body></html>\n'
const recordOf = (content) => ({ output: { path: OUT_REL, sha256: sha256(content) } })

test('R8 例外の狭さ: コメントを数えないのは、パスと sha256 が記録と一致する写しだけ', () => {
	const record = recordOf(COMMENTED)
	const errors = (pages, rec = record) => withSite({ record: rec, pages }, checkComments)
	assert.deepEqual(errors({ [OUT_REL]: COMMENTED }), [])
	for (const [name, pages, rec] of [
		['1 バイト変えた写し', { [OUT_REL]: COMMENTED.replace('x', 'y') }],
		['改行が CRLF の写し', { [OUT_REL]: COMMENTED.replace('\n', '\r\n') }],
		['別のパスの同じ中身', { 'docs/api/index.html': COMMENTED }],
		['下の階層の同じ中身', { 'docs/api/reference/x/index.html': COMMENTED }],
		['普通のページ', { 'index.html': '<p><!-- y --></p>' }],
		['記録の無い根', { [OUT_REL]: COMMENTED }, null],
		['出力の欄の無い記録', { [OUT_REL]: COMMENTED }, {}],
	]) {
		assert.equal(errors(pages, rec).length, 1, name)
	}

	const bytes = Buffer.from(COMMENTED)
	assert.equal(isVerifiedGeneratedCopy(OUT_REL, bytes, record), true)
	assert.equal(isVerifiedGeneratedCopy('index.html', bytes, record), false)
	assert.equal(isVerifiedGeneratedCopy(OUT_REL, bytes, null), false)
})

test('R8 根の無い ctx でも例外にならず、コメントを数える', () => {
	assert.equal(readCopyRecord(undefined), null)
	const ctx = { listHtml: () => [OUT_REL], read: () => COMMENTED }
	assert.equal(checkComments(ctx).length, 1)
})

test('R8 出力の検査: 写しが無い・1 バイトでも違えば落ち、記録の無い根では何もしない', () => {
	const record = recordOf(COMMENTED)
	const errors = (pages, rec = record) => withSite({ record: rec, pages }, checkCopyOutput)
	assert.deepEqual(errors({ [OUT_REL]: COMMENTED }), [])
	assert.equal(errors({ [OUT_REL]: `${COMMENTED} ` }).length, 1)
	const top = '<html><head><link rel="canonical" href="https://www.deepmosaic.co.jp/"></head></html>'
	assert.equal(errors({ 'index.html': top }).length, 1)
	assert.deepEqual(errors({ 'index.html': '<p>ほかの検査の模型</p>' }), [])
	assert.equal(errors({ [OUT_REL]: COMMENTED }, { output: { ...record.output, path: 'index.html' } }).length, 1)
	assert.deepEqual(errors({}, null), [])
})

// ── 本物の写しと記録 ────────────────────────────────────────────────────────

const COPY = readFileSync(join(ROOT, OUT_REL))
const COPY_HTML = COPY.toString('utf8')
const INLINE = /(<script\b[^>]*>)([\s\S]*?)<\/script>/g
const COPY_MARKUP = COPY_HTML.replace(INLINE, '$1</script>')

test('R4 記録と実物: sha256 と置き場が一致し、枝の名前・絶対パス・チケットの番号の形が無い', () => {
	const text = read(ROOT, RECORD_REL)
	const record = JSON.parse(text)
	assert.deepEqual(record.output, { path: OUT_REL, sha256: sha256(COPY) })
	assert.equal(record.desktop_ref.branch, null)
	assert.doesNotMatch(text, /[a-z]:[\\/]|"[\\/]|\bT-\d/i)
})

test('R4 案内の写し: 記録の行が決めた置き場と同じで、sha256 が写しの生のバイトと一致する', () => {
	const { guides } = JSON.parse(read(ROOT, RECORD_REL))
	const expected = GUIDES.map(({ lang, from, to }) => ({
		lang,
		path: from,
		output: to,
		sha256: sha256(readFileSync(join(ROOT, to))),
	}))
	assert.deepEqual(guides, expected)
})

test('R6 CSP: meta は 1 つで、ハッシュは写しの inline のスクリプト 2 つと過不足なく一致する', () => {
	const scripts = [...COPY_HTML.matchAll(INLINE)]
	assert.equal(scripts.length, 2)
	assert.deepEqual(hashesIn(COPY_HTML), scripts.map(([, , body]) => hashOf(body)).sort())
})

test('R6 外を読む要素と、サイトの根からのリンクが、スクリプトの外に無い', () => {
	assert.match(COPY_MARKUP, /<a\b[^>]*\shref="#\/./, '陽性対照: 先に描いた目次のリンク')
	assert.doesNotMatch(COPY_MARKUP, /<(?:script|img)\b[^>]*\ssrc\s*=\s*["']?(?:https?:)?\/\//i)
	assert.doesNotMatch(COPY_MARKUP, /<link\b[^>]*\shref\s*=\s*["']?(?:https?:)?\/\//i)
	assert.doesNotMatch(COPY_MARKUP, /href="\//)
})

test('R6 埋め込まれた仕様: servers は 1 つだけで、全部の鍵と文字列に出さない名前が無い', () => {
	const spec = JSON.parse(COPY_HTML.match(/const __redoc_definition = (.*);$/m)[1])
	assert.deepEqual(spec.servers, [{ url: 'http://127.0.0.1:33376' }])
	const texts = new Set()
	const collect = (node) => {
		if (typeof node === 'string') texts.add(node)
		else if (node && typeof node === 'object') {
			for (const [key, value] of Object.entries(node)) {
				texts.add(key)
				collect(value)
			}
		}
	}
	collect(spec)
	assert.ok(texts.has('/v1/detections'), '陽性対照: 経路の名前')
	assert.deepEqual([...texts].filter((text) => findNames(text, TECH_NAMES).length + findApiNames(text).length > 0), [])
})

test('R7 表記: 写しに @license が在る', () => {
	assert.ok(COPY_HTML.includes('@license'))
})

test('写しは CSS の走査の対象から外す (仕様書の語を class として拾わない)', () => {
	const lines = readFileSync(join(ROOT, 'src', 'app.css'), 'utf8').split(/\r?\n/)
	assert.ok(lines.includes('@source "../docs/**/*.html";'), '陽性対照: docs/ は走査の対象')
	assert.ok(lines.includes('@source not "../docs/api/reference";'))
})
