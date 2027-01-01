// デスクトップ API の案内のページ (docs/api/index.html) と、描く部品・原稿の写し・データの仕様テスト。
//
//   node --test src/lib/desktop-api-page.test.js
//
//   - ページと写しのソース: front matter・手元の URL・トークンの形・返さない物・出さない名前・版と URL の出どころ・導線
//   - ビルド出力の検査 (scripts/i18n/checks/desktop-api.mjs) の案内の分を、小さな文字列と一時フォルダの作り物で見る
//   - `_site` は読まない (CI では npm test がビルドの前に走る)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { GUIDE_SECTION_IDS, readGuide, RECORD_REL, TOKEN_VALUE } from '../../scripts/desktop-api/sync-reference.mjs'
import { makeContext } from '../../scripts/i18n/check-site.mjs'
import check, { GUIDE_PAGES, guidePageProblems } from '../../scripts/i18n/checks/desktop-api.mjs'
import { compareStructure } from '../../scripts/i18n/parity.mjs'
import { findApiNames, findNames, TECH_NAMES } from './name-guard.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (rel) => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const PAGES = [
	{
		lang: 'ja',
		file: 'docs/api/index.html',
		guide: '_includes/desktop-api/guide/ja.md',
		prefix: '',
		name: 'デスクトップ API',
		otherProduct: 'API 利用',
		visibleSample: 'Microsoft Store 版',
		sinceText: ' 以降の機能です',
	},
	{
		lang: 'en',
		file: 'en/docs/api/index.html',
		guide: '_includes/desktop-api/guide/en.md',
		prefix: '/en',
		name: 'Desktop API',
		otherProduct: 'API use',
		visibleSample: 'Microsoft Store version',
		sinceText: ' or later.',
	},
	{
		lang: 'zh-tw',
		file: 'zh-tw/docs/api/index.html',
		guide: '_includes/desktop-api/guide/zh-tw.md',
		prefix: '/zh-tw',
		name: '桌面 API',
		otherProduct: 'API 使用與系統整合',
		visibleSample: 'Microsoft Store 版',
		sinceText: ' 或更新版本的功能',
	},
].map((page) => {
	const source = readSource(page.file)
	const [, head, body] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
	const field = (key) => head.match(new RegExp(`^${key}: *(.+)$`, 'm'))?.[1]
	return { ...page, source, head, body, field, text: readSource(page.guide) }
})
const PARTIAL = readSource('_includes/desktop-api/guide.html').replace(/\{%-? comment -?%\}[\s\S]*?\{%-? endcomment -?%\}/g, '')
const DATA = Object.fromEntries(
	[...readSource('_data/desktop_api.yml').matchAll(/^(\w+): *"?([^"\n]+)"?$/gm)].map(([, key, value]) => [key, value]),
)

/** 全部の言語のページで fn を呼ぶ。 */
const onPages = (name, fn) => {
	for (const page of PAGES) test(`${name} (${page.lang})`, () => fn(page))
}

// ── ページと写しのソース ────────────────────────────────────────────────────

onPages('P1 front matter: 必須の欄が在り、h1 は原稿の題と同じ', ({ head, body, field, name, text }) => {
	assert.equal(field('layout'), 'default')
	assert.ok(field('title').includes(name))
	assert.ok(field('seo_title'))
	assert.ok(field('description'))
	assert.match(head, /^schemas:\n(?: +- .+\n)*? +- breadcrumb$/m)
	assert.equal(`# ${body.match(/<h1[^>]*>([^<]*)<\/h1>/)[1]}`, text.split('\n')[0])
})

onPages('P2 呼び分け: 別の製品の呼び名を使わない', ({ source, text, otherProduct }) => {
	for (const content of [source, text]) assert.ok(!content.toLowerCase().includes(otherProduct.toLowerCase()))
})

/** 手元の URL の決まりから外れた物の文。 */
function localUrlProblems(text) {
	const problems = []
	if (readGuide(text).blocks.some((block) => /localhost|::1|0\.0\.0\.0/i.test(block))) problems.push('コードの塊の宛先')
	const lines = text.split('\n').filter((line) => /localhost/i.test(line))
	if (lines.some((line) => !line.includes('127.0.0.1'))) problems.push('127.0.0.1 の無い行の localhost')
	if ((text.match(/localhost/gi) ?? []).length > 2) problems.push('localhost の数')
	if (/127\.0\.0\.1:(?!33376(?!\d))/.test(text)) problems.push('ポート')
	return problems
}

onPages('P3 手元の URL: 127.0.0.1:33376 だけを案内する', ({ text }) => {
	assert.ok(text.includes('http://127.0.0.1:33376/'), '陽性対照: 写しに URL が在る')
	assert.deepEqual(localUrlProblems(text), [])
})

test('P3 手元の URL: 決まりから外れた文は当たる', () => {
	const both = '`localhost` ではなく `127.0.0.1`'
	assert.deepEqual(localUrlProblems(`${both}\n${both}\n`), [])
	const cases = [
		['```\nhttp://localhost:33376/mcp # 127.0.0.1\n```', ['コードの塊の宛先']],
		['```\nhttp://[::1]:33376\n```', ['コードの塊の宛先']],
		['localhost を使う', ['127.0.0.1 の無い行の localhost']],
		[`${both}\n${both}\n${both}`, ['localhost の数']],
		['127.0.0.1:12345', ['ポート']],
		['127.0.0.1:333760', ['ポート']],
	]
	for (const [text, expected] of cases) assert.deepEqual(localUrlProblems(text), expected, text)
})

onPages('P4 トークン: 値の形の文字列が無く、環境変数の名前は決めた 2 つだけ', ({ source, text }) => {
	for (const content of [source, text]) assert.doesNotMatch(content, TOKEN_VALUE)
	const names = [...new Set(text.match(/DEEPMOSAIC_[A-Z0-9_]+/g))].sort()
	assert.deepEqual(names, ['DEEPMOSAIC_AUTH', 'DEEPMOSAIC_DESKTOP_API_TOKEN'])
})

onPages('P5 返さない物: コードの例に、API が返さない項目が無い', ({ text }) => {
	const { blocks } = readGuide(text)
	assert.ok(blocks.length > 0)
	for (const block of blocks) {
		assert.doesNotMatch(block, /"(?:thumbnail|frame_path|gender|email|organization_name)"/)
	}
})

const hiddenNames = (text) => [...findNames(text, TECH_NAMES), ...findApiNames(text)]

onPages('P6 出さない名前: 写しの全文とページの見える文に無い', ({ body, field, text, visibleSample }) => {
	const visible = body.replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|<[^>]+>/g, ' ')
	assert.ok(visible.includes(visibleSample), '陽性対照: 見える文が読めている')
	for (const content of [text, visible, field('title'), field('seo_title'), field('description')]) {
		assert.deepEqual(hiddenNames(content), [])
	}
	assert.ok(hiddenNames(`${text}\nFFmpeg\n`).includes('FFmpeg'), '陽性対照: 名前を足すと当たる')
})

onPages('P7 版と URL: ページと写しに直書きせず、データから引く', ({ source, body, text, sinceText }) => {
	for (const content of [source, text]) assert.doesNotMatch(content, /\b2\.\d{2}\b/)
	const used = [...body.matchAll(/\{\{ *(?:API|site\.data\.desktop_api)\.(\w+) *\}\}/g)].map(([, key]) => key)
	assert.deepEqual([...new Set(used)].sort(), ['base_url', 'min_version', 'reference_path'])
	assert.ok(body.split(/\.min_version *\}\}/)[1].startsWith(sinceText))
	assert.ok(!body.includes('127.0.0.1'))
})

test('P7 データ: 版・URL・仕様書のパスは決めた値', () => {
	assert.deepEqual(DATA, {
		min_version: '2.32',
		base_url: 'http://127.0.0.1:33376',
		reference_path: '/docs/api/reference/',
	})
})

onPages('P8 導線: 仕様書と相談のリンク・仕様書の節・本文の部品が在る', ({ body, prefix }) => {
	assert.match(body, /<a href="\{\{ *(?:API|site\.data\.desktop_api)\.reference_path *\}\}"/)
	assert.ok(body.includes(`<a href="${prefix}/enterprise/inquiry/"`))
	assert.ok(body.includes('<section id="reference"'))
	assert.match(body, /\{% include desktop-api\/guide\.html toc_label="[^"]+" %\}/)
})

/** 英中の本文に書いたサイトの中へのリンクのうち、同じ言語を向いていない物。 */
const foreignLinks = (body, prefix) =>
	[...body.matchAll(/href="(\/[^"]*)"/g)].map(([, href]) => href).filter((href) => !href.startsWith(`${prefix}/`))

onPages('P8 導線: 本文のリンクは同じ言語のページを向く', ({ body, text, prefix }) => {
	assert.deepEqual(foreignLinks(body, prefix), [])
	assert.doesNotMatch(text, /\]\(\//)
	if (prefix) assert.deepEqual(foreignLinks(`${body}<a href="/docs/web/">`, prefix), ['/docs/web/'], '陰性対照')
})

test('P8 導線: 使い方の組織の節・フッター・llms から案内へ行ける', () => {
	for (const { lang, prefix, name } of PAGES) {
		const team = readSource(`_includes/docs/${lang === 'ja' ? '' : `${lang}/`}07-team.html`)
		assert.ok(team.includes(`<a href="${prefix}/docs/api/">${name}</a>`), lang)
		assert.ok(team.includes('{{ site.data.desktop_api.min_version }}'), lang)
		if (prefix) assert.match(readSource(`_data/l10n/${lang}/nav.yml`), new RegExp(`^desktop_api: "${name}"`, 'm'))
	}
	assert.match(readSource('_includes/footer.html'), /<a href="\/docs\/api\/"[^>]*>デスクトップ API<\/a>/)
	assert.match(readSource('_includes/footer-intl.html'), /<a href="\{\{ L\.url_prefix \}\}\/docs\/api\/"[^>]*>\{\{ N\.desktop_api \}\}<\/a>/)
	for (const rel of ['llms.txt', 'llms-full.txt']) assert.ok(readSource(rel).includes('{{ U }}/docs/api/'), rel)
})

const [JA, ...TRANSLATED] = PAGES
for (const { lang, source, field } of TRANSLATED) {
	test(`P9 訳: front matter の元が ja のページで、構造が ja と同じ (${lang})`, () => {
		assert.deepEqual(['lang', 'permalink', 'ja_url', 'source'].map(field), [lang, `/${lang}/docs/api/`, '/docs/api/', JA.file])
		assert.deepEqual(compareStructure(JA.source, source), [])
	})
}

onPages('P10 更新日: データ・部品・その言語の写しの更新も、sitemap の更新日に数える', ({ file, guide }) => {
	const line = readSource('_config.yml').split('\n').find((row) => row.startsWith(`  ${file}: `))
	assert.equal(line, `  ${file}: [_data/desktop_api.yml, _includes/desktop-api/guide.html, ${guide}]`)
})

test('P8 部品: 3 言語で使うので仮名と漢字を持たず、節の id は決めた並び', () => {
	assert.doesNotMatch(PARTIAL, /[\u3040-\u30ff\u3400-\u9fff]/)
	assert.deepEqual(PARTIAL.match(/assign ids = "([^"]*)"/)[1].split(','), GUIDE_SECTION_IDS)
})

test('P8 出力の検査は、案内の全部のページを見る', () => {
	assert.deepEqual(GUIDE_PAGES, PAGES.map(({ file, guide }) => ({ page: file, guide })))
})

// ── ビルド出力の検査 ────────────────────────────────────────────────────────

const GUIDE = `# Guide
${GUIDE_SECTION_IDS.map((id, i) => `\n## ${i + 1}. ${id} & more\n\n本文\n`).join('')}
| a | b |
|---|---|
| 1 | 2 |

### \`x\` の語

[a](https://example.com)

\`\`\`text
Authorization: Bearer <token>
"a" & 'b'
\`\`\`
`
const sectionHtml = (id, title, body) => `<section id="${id}" class="x">\n  <h2 class="y">${title}</h2>\n${body}</section>\n`
const HTML = `<html lang="ja"><head><script>const a = "{{ ** }}"</script></head><body>
<a href="/docs/api/reference/" class="z">仕様書</a>
${GUIDE_SECTION_IDS.map((id, i) => sectionHtml(id, `${i + 1}. ${id} &amp; more`, i < 10 ? '<p>本文</p>\n' : `<div class="scroll-x"><table><tr><th>a</th></tr></table></div>
<h3 class="z"><code>x</code> の語</h3>
<p><a target="_blank" rel="noopener noreferrer" href="https://example.com">a</a></p>
<pre><code class="language-text">Authorization: Bearer &lt;token&gt;
"a" &amp; 'b'
</code></pre>
`)).join('')}${sectionHtml('reference', '仕様書', '<p><code>http://127.0.0.1:33376/docs</code></p>\n')}</body></html>
`
const problemsOf = (html) => guidePageProblems({ html, guide: GUIDE })

test('O1 案内のページ: 写しのとおりに描いた物は合格', () => {
	assert.deepEqual(problemsOf(HTML), [])
})

test('O1 案内のページ: 描き方が 1 つでも外れると、その理由で当たる', () => {
	const about = sectionHtml('about', '1. about &amp; more', '<p>本文</p>\n')
	const setup = sectionHtml('setup', '2. setup &amp; more', '<p>本文</p>\n')
	const cases = [
		['節が足りない', [setup, ''], /節の id/],
		['節の順が違う', [about + setup, setup + about], /節の id/],
		['id の重なり', ['<p>本文</p>', '<p id="setup">本文</p>'], /id が重なっている: setup/],
		['見出しの文', ['2. setup', '2. set up'], /見出し/],
		['仕様書へのリンク', ['href="/docs/api/reference/"', 'href="/docs/"'], /仕様書へのリンク/],
		['コードの塊の改行', ['&lt;token&gt;\n', '&lt;token&gt; '], /コードの塊が写しと違う/],
		['コードの塊が無い', [/<pre>[\s\S]*<\/pre>/, ''], /コードの塊が写しと違う/],
		['エスケープの漏れ', ['&lt;token&gt;', '<token>'], /エスケープしていない/],
		['表', [/<table>.*<\/table>/, ''], /表の数/],
		['表の枠', ['<div class="scroll-x">', '<div>'], /枠に入っていない表/],
		['小見出し', ['</code> の語', '</code>'], /小見出しが写しと違う/],
		['外へのリンク', [' rel="noopener noreferrer"', ''], /外へのリンクに rel が無い/],
		['強調の描き残し', ['<p>本文</p>', '<p>**本文**</p>'], /描き残しが在る: \*\*/],
		['コードの描き残し', ['<p>本文</p>', '<p>```text</p>'], /描き残しが在る: ```/],
		['リンクの描き残し', ['<p>本文</p>', '<p>[a](https://example.com)</p>'], /描き残しが在る: \]\(http/],
		['Liquid の描き残し', ['<p>本文</p>', '<p>{{ x }}</p>'], /描き残しが在る: \{\{/],
		['属性の localhost', ['class="z"', 'title="http://localhost:33376"'], /手元の宛先/],
		['ポート', ['127.0.0.1:33376', '127.0.0.1:12345'], /ポート/],
		['トークンの値', ['<p>本文</p>', `<p>dmd_${'a1'.repeat(4)}</p>`], /トークン/],
		['記号の入ったトークンの値', ['<p>本文</p>', `<p>dmd_${'a-_1'.repeat(2)}</p>`], /トークン/],
	]
	for (const [name, [from, to], reason] of cases) {
		const html = HTML.replace(from, () => to)
		assert.notEqual(html, HTML, name)
		const problems = problemsOf(html)
		assert.ok(problems.some((problem) => reason.test(problem)), `${name}: ${problems.join(' / ')}`)
	}
})

const [{ page: PAGE, guide: GUIDE_COPY }] = GUIDE_PAGES
const TOP = '<html><head><link rel="canonical" href="https://www.deepmosaic.co.jp/"></head></html>'

/** 記録 (null なら無し) と案内の写しを持つ根と、pages の _site を一時フォルダに作り、検査の結果を返す。 */
function runCheck(record, pages) {
	const root = mkdtempSync(join(tmpdir(), 'desktop-api-page-'))
	try {
		const files = { [GUIDE_COPY]: GUIDE, ...(record && { [RECORD_REL]: JSON.stringify(record) }) }
		for (const [rel, content] of Object.entries(pages)) files[`_site/${rel}`] = content
		for (const [rel, content] of Object.entries(files)) {
			mkdirSync(dirname(join(root, rel)), { recursive: true })
			writeFileSync(join(root, rel), content)
		}
		return check(makeContext(join(root, '_site'), root))
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}
const aboutGuide = (problems) => problems.filter((problem) => problem.startsWith(`${PAGE}: `))

test('O2 出力の検査: 記録に案内の写しが在るときだけ、案内のページを見る', () => {
	const record = { guides: [{ output: GUIDE_COPY }] }
	const broken = HTML.replace('<p>本文</p>', '<p>**</p>')
	assert.deepEqual(runCheck(null, { 'index.html': TOP, [PAGE]: broken }), [])
	assert.deepEqual(aboutGuide(runCheck({}, { 'index.html': TOP, [PAGE]: broken })), [])
	assert.deepEqual(aboutGuide(runCheck(record, { 'index.html': TOP, [PAGE]: HTML })), [])
	assert.equal(aboutGuide(runCheck(record, { 'index.html': TOP, [PAGE]: broken })).length, 1)
})

test('O2 出力の検査: ページが無いことは、本物のビルドの出力でだけ数える', () => {
	const record = { guides: [{ output: GUIDE_COPY }] }
	assert.deepEqual(aboutGuide(runCheck(record, { 'index.html': TOP })), [`${PAGE}: 案内のページが出力に無い`])
	assert.deepEqual(runCheck(record, { 'index.html': '<p>ほかの検査の模型</p>' }), [])
})

test('O2 出力の検査: 仕様書の写しの当たりと案内の当たりは、両方が出る', () => {
	const problems = runCheck({ guides: [{ output: GUIDE_COPY }] }, { 'index.html': TOP, [PAGE]: HTML.replace('<p>本文</p>', '<p>**</p>') })
	assert.equal(problems.length, 2)
	assert.match(problems[0], /^docs\/api\/reference\/index\.html: /)
	assert.match(problems[1], /描き残し/)
})
