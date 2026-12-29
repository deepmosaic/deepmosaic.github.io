// サイトの Content-Security-Policy (meta) と外部の資源の SRI の仕様テスト。
//
//   node --test src/lib/i18n-site-csp.test.js
//
//   - ソース: layout が CSP の meta を最初の script / link より前に include する。方針の正は `_data/csp.yml`。
//   - ソース: 実行される inline の <script> は 1 行で、その sha256 が `_data/csp.yml` にある。使われていない hash を残さない。
//     道具が作った写し 1 本 (記録と sha256 が一致する物) だけは見ない。手で直せば例外が外れる。
//   - ソース: 計測の送り先 (googletagmanager・google-analytics・cloudflareinsights) は `tracking:` の側にだけある (no_tracking のページに出さない)。
//   - ソース: 版を固定した外部の script / stylesheet は integrity (sha384) と crossorigin="anonymous" を持つ。
//   - check-site のモジュール `scripts/i18n/checks/csp.mjs` の単体 (作ったページの文字列で、陽性対照と陰性対照)。
//   - `_site` は読まない (CI では npm test がビルドの前に走る)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, sep } from 'node:path'

import { checkPage, parsePolicy, allows } from '../../scripts/i18n/checks/csp.mjs'
import { isVerifiedGeneratedCopy, readCopyRecord } from '../../scripts/i18n/checks/public.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')
const sha256 = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`

const SKIP_DIRS = new Set(['node_modules', '_site', 'e2e', 'scripts', '.git', '.github', 'assets', 'spec-out', 'test-results'])

/** ページと部品のソース (.html) の一覧 */
function sourceHtml() {
	const out = []
	const walk = (d) => {
		for (const name of readdirSync(d)) {
			const abs = join(d, name)
			if (statSync(abs).isDirectory()) {
				if (!SKIP_DIRS.has(name) && !name.startsWith('.')) walk(abs)
			} else if (name.endsWith('.html')) out.push(relative(ROOT, abs).split(sep).join('/'))
		}
	}
	walk(ROOT)
	return out.sort()
}

/** Liquid と HTML のコメントを除く */
const stripComments = (s) =>
	s.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, '').replace(/<!--[\s\S]*?-->/g, '')

/** 属性の無い <script> (= 実行される inline の script) の中身 */
const inlineScripts = (html) => [...stripComments(html).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])

/** `_data/csp.yml` の節 (`directives:` / `tracking:`) の行の値を `名前 → 値` で返す */
function cspSection(name) {
	const text = read('_data/csp.yml')
	const out = new Map()
	let inSection = false
	for (const raw of text.split(/\r?\n/)) {
		if (/^\S/.test(raw) && !raw.startsWith('#')) inSection = raw.startsWith(`${name}:`)
		else if (inSection) {
			const m = raw.match(/^\s+([a-z-]+):\s*"([^"]*)"\s*$/)
			if (m) out.set(m[1], m[2])
		}
	}
	return out
}

test('layout: CSP の meta を最初の script・link より前に include する', () => {
	const live = stripComments(read('_layouts/default.html'))
	const at = live.indexOf('{% include csp-meta.html %}')
	assert.ok(at > 0, 'csp-meta.html を include していない')
	assert.ok(at < live.indexOf('<script'), 'CSP の meta が最初の <script> より後ろ')
	assert.ok(at < live.indexOf('<link'), 'CSP の meta が最初の <link> より後ろ')
	assert.ok(live.indexOf('<meta http-equiv="Content-Type"') < at, '文字コードの meta を先頭に置く')
})

test('csp-meta.html: 方針は _data/csp.yml から組み、no_tracking では tracking の側を足さない', () => {
	const src = stripComments(read('_includes/csp-meta.html'))
	assert.match(src, /<meta http-equiv="Content-Security-Policy" content="/)
	assert.match(src, /site\.data\.csp\.directives/)
	assert.match(src, /site\.data\.csp\.tracking/)
	assert.match(src, /\{%-? unless page\.no_tracking -?%\}/)
	for (const host of ['googletagmanager', 'google-analytics', 'cloudflareinsights']) {
		assert.equal(src.includes(host), false, `${host} を部品に直書きしない`)
	}
})

test('_data/csp.yml: 必須の指示があり、script-src に unsafe-inline / unsafe-eval を入れない', () => {
	const d = cspSection('directives')
	for (const name of ['default-src', 'script-src', 'style-src', 'img-src', 'connect-src', 'object-src', 'base-uri', 'form-action']) {
		assert.ok(d.has(name), `${name} が無い`)
	}
	assert.equal(d.get('object-src'), "'none'")
	assert.match(d.get('base-uri'), /'self'|'none'/)
	assert.doesNotMatch(d.get('script-src'), /unsafe-inline|unsafe-eval|\*(?!\.)/)
	assert.equal(d.has('frame-ancestors'), false, 'frame-ancestors は meta では効かない (応答ヘッダで付ける)')
})

test('_data/csp.yml: 計測の送り先は tracking の側にだけある', () => {
	const d = cspSection('directives')
	const t = cspSection('tracking')
	for (const [name, value] of d) {
		for (const host of ['googletagmanager', 'google-analytics', 'analytics.google', 'doubleclick', 'google.com', 'cloudflareinsights']) {
			assert.equal(value.includes(host), false, `directives の ${name} に ${host} がある`)
		}
	}
	assert.match(t.get('script-src') ?? '', /https:\/\/www\.googletagmanager\.com/)
	assert.match(t.get('script-src') ?? '', /https:\/\/static\.cloudflareinsights\.com/)
	assert.match(t.get('connect-src') ?? '', /https:\/\/cloudflareinsights\.com/)
	// Google シグナル・広告のリンクが有効な GA4 は *.g.doubleclick.net・*.google.com にも送る
	for (const name of ['connect-src', 'img-src']) {
		for (const src of ['https://*.g.doubleclick.net', 'https://*.google.com']) {
			assert.ok((t.get(name) ?? '').split(/\s+/).includes(src), `tracking の ${name} に ${src} が無い`)
		}
	}
	for (const name of t.keys()) assert.ok(d.has(name), `tracking の ${name} が directives に無い (足す先が無い)`)
})

test('inline の script: 1 行で、sha256 が _data/csp.yml にあり、余分な hash が無い', () => {
	const csp = read('_data/csp.yml')
	const listed = new Set(csp.match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? [])
	const used = new Set()
	const record = readCopyRecord(ROOT)
	for (const rel of sourceHtml()) {
		const bytes = readFileSync(join(ROOT, rel))
		if (isVerifiedGeneratedCopy(rel, bytes, record)) continue
		for (const body of inlineScripts(bytes.toString('utf8'))) {
			assert.equal(/[\r\n]/.test(body), false, `${rel}: inline の script は 1 行にする (改行の形で hash が変わる)`)
			assert.equal(/\{\{|\{%/.test(body), false, `${rel}: inline の script に Liquid を入れない (hash が固定できない)`)
			const h = sha256(body)
			used.add(h)
			assert.ok(listed.has(h), `${rel}: inline の script の hash ${h} が _data/csp.yml に無い: ${body.slice(0, 60)}`)
		}
	}
	for (const h of listed) assert.ok(used.has(h), `_data/csp.yml の ${h} はどの inline の script にも当たらない`)
	assert.ok(used.size >= 3)
})

test('layout: 版を固定した外部の script / stylesheet は SRI (sha384) と crossorigin を持つ', () => {
	const live = stripComments(read('_layouts/default.html'))
	const tags = [...live.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="https:\/\/vjs\.zencdn\.net\/[^"]+"[^>]*>/g)].map((m) => m[0])
	assert.equal(tags.length, 2, 'video.js の script と stylesheet')
	for (const tag of tags) {
		assert.match(tag, /\sintegrity="sha384-[A-Za-z0-9+/]{64}"/, tag)
		assert.match(tag, /\scrossorigin="anonymous"/, tag)
	}
})

test('gtag の inline は 1 行のまま測定 ID を持つ', () => {
	assert.ok(read('_layouts/default.html').includes("<script>window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', 'G-6EKGBQ8QWS');</script>"))
})

// --- checks/csp.mjs の単体 ---

const INLINE = "document.documentElement.classList.add('js');"
const POLICY = [
	"default-src 'self'",
	`script-src 'self' ${sha256(INLINE)} https://www.googletagmanager.com https://vjs.zencdn.net`,
	"style-src 'self' 'unsafe-inline' https://vjs.zencdn.net",
	"img-src 'self' data: https://*.google-analytics.com",
	"media-src 'self' https://media.example.workers.dev",
	"frame-src https://www.youtube-nocookie.com",
	"connect-src 'self'",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
].join('; ')

const page = ({ policy = POLICY, head = '', body = '', beforeMeta = '' } = {}) =>
	`<!DOCTYPE html><html lang="ja"><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>${beforeMeta}` +
	(policy === null ? '' : `<meta http-equiv="Content-Security-Policy" content="${policy}">`) +
	`<script>${INLINE}</script><link rel="canonical" href="https://www.deepmosaic.co.jp/" />` +
	`<script async src="https://www.googletagmanager.com/gtag/js?id=G-X"></script>` +
	`<link href="/assets/dist/app.css?v=1" rel="stylesheet" media="screen"/>${head}</head><body>${body}` +
	`<img src="/assets/img/a.webp" width="1" height="1"><script type="application/ld+json">{"a":1}</script>` +
	`<script type="module" src="/assets/dist/app.js?v=1"></script></body></html>`

test('checks/csp: parsePolicy と allows', () => {
	const p = parsePolicy(POLICY)
	assert.deepEqual(p.get('object-src'), ["'none'"])
	assert.equal(allows(p, 'script-src', '/assets/dist/app.js'), true)
	assert.equal(allows(p, 'script-src', 'https://www.deepmosaic.co.jp/x.js'), true)
	assert.equal(allows(p, 'script-src', 'https://evil.example/x.js'), false)
	assert.equal(allows(p, 'img-src', 'https://region1.google-analytics.com/g'), true)
	assert.equal(allows(p, 'img-src', 'https://google-analytics.com.evil.example/g'), false)
	assert.equal(allows(p, 'img-src', 'data:image/png;base64,AA'), true)
	assert.equal(allows(p, 'font-src', '/assets/fonts/a.woff2'), true, '無い指示は default-src に落ちる')
	assert.equal(allows(p, 'frame-src', '/x'), false)
})

test('checks/csp: 陽性対照は通る', () => {
	assert.deepEqual(checkPage('index.html', page()), [])
})

test('checks/csp: 陰性対照', () => {
	const cases = [
		['meta が無い', page({ policy: null }), 'Content-Security-Policy の meta が無い'],
		['meta が 2 つ', page({ head: `<meta http-equiv="Content-Security-Policy" content="${POLICY}">` }), '2 つ'],
		['meta が script より後ろ', page({ beforeMeta: '<script src="/a.js"></script>' }), '最初の'],
		['inline の hash が無い', page({ body: '<script>alert(1)</script>' }), 'inline の script'],
		['外部の script の送り元が無い', page({ body: '<script src="https://cdn.evil.example/x.js"></script>' }), 'script-src'],
		['版を固定した外部の script に SRI が無い', page({ body: '<script src="https://vjs.zencdn.net/8.23.9/video.min.js"></script>' }), 'integrity'],
		['crossorigin が無い', page({ body: '<script src="https://vjs.zencdn.net/8.23.9/video.min.js" integrity="sha384-ib5Ib2/u3skvx/UC1qt1wTRh1Gm8vlpDE2/+nPkKepgbYrTS56FP1RX+Wl+41d48"></script>' }), 'crossorigin'],
		['外部の stylesheet に SRI が無い', page({ head: '<link href="https://vjs.zencdn.net/8.23.9/video-js.css" rel="stylesheet"/>' }), 'integrity'],
		['http の参照', page({ body: '<img src="http://www.deepmosaic.co.jp/a.webp">' }), 'http://'],
		['inline のイベント', page({ body: '<button onclick="x()">x</button>' }), 'イベント'],
		['javascript: の URL', page({ body: '<a href="javascript:void(0)">x</a>' }), 'javascript:'],
		['script-src に unsafe-inline', page({ policy: POLICY.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'") }), 'unsafe-inline'],
		['object-src が none でない', page({ policy: POLICY.replace("object-src 'none'", "object-src 'self'") }), 'object-src'],
		['base-uri が無い', page({ policy: POLICY.replace("; base-uri 'self'", '') }), 'base-uri'],
		['frame-ancestors を meta に書く', page({ policy: `${POLICY}; frame-ancestors 'none'` }), 'frame-ancestors'],
		['動画の送り元が無い', page({ body: '<video><source src="https://other.example/a.mp4"></video>' }), 'media-src'],
		['iframe の送り元が無い', page({ body: '<iframe src="https://www.youtube.com/embed/x"></iframe>' }), 'frame-src'],
		['img の送り元が無い', page({ body: '<img src="https://img.example/a.webp">' }), 'img-src'],
	]
	for (const [label, html, want] of cases) {
		const errors = checkPage('x/index.html', html)
		assert.ok(errors.length > 0, `${label}: エラーにならない`)
		assert.ok(errors.some((e) => e.includes(want) && e.startsWith('x/index.html')), `${label}: 「${want}」を含むエラーが無い: ${errors.join(' / ')}`)
	}
})

test('checks/csp: 実体参照の入った content を戻して読む・計測の送り元は SRI を求めない', () => {
	const html = page({ policy: POLICY.replace(/'/g, '&#39;') })
	assert.deepEqual(checkPage('index.html', html), [])
	assert.deepEqual(checkPage('index.html', page({ head: '<script type="module" src="https://www.googletagmanager.com/x.js"></script>' })), [])
})
