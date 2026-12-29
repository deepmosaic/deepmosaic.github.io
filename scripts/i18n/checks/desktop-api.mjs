// デスクトップ API の仕様書の写しと案内のページが、ビルド出力に正しく出ていることの検査 (check-site のモジュール)。
//
//   - 記録 (scripts/desktop-api/reference.source.json) が在るとき: _site に写しが在り、生のバイトの sha256 が記録と一致する
//   - 記録に案内の写しの行が在るとき: 案内のページが、原稿の写しを節・見出し・コード・表の漏れなく描いている (guidePageProblems)
//   - 記録の無い根では何もしない。写しやページが無いことは、ほかの検査の模型 (トップが canonical を持たない) では数えない (checks/complete.mjs と同じ線引き)

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { GUIDE_SECTION_IDS, OUT_REL, readGuide, TOKEN_VALUE } from '../../desktop-api/sync-reference.mjs'
import { isVerifiedGeneratedCopy, readCopyRecord } from './public.mjs'

/** 案内のページ (出力) と、描いている原稿の写し (ソース)。 */
export const GUIDE_PAGES = [
	{ page: 'docs/api/index.html', guide: '_includes/desktop-api/guide/ja.md' },
	{ page: 'en/docs/api/index.html', guide: '_includes/desktop-api/guide/en.md' },
	{ page: 'zh-tw/docs/api/index.html', guide: '_includes/desktop-api/guide/zh-tw.md' },
]

const SECTION_IDS = [...GUIDE_SECTION_IDS, 'reference']
const LEFTOVERS = ['**', '```', '](http', '{{', '{%']

/** ja のトップがレイアウトを通っている (= 本物のビルド出力) か。 */
const isBuilt = (ctx) => ctx.exists('index.html') && /<link rel="canonical"/.test(ctx.read('index.html'))

const ENTITIES = { lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' }
const unescapeHtml = (html) => html.replace(/&(lt|gt|quot|#39|amp);/g, (_, name) => ENTITIES[name])
const textOf = (html) => unescapeHtml(html.replace(/<[^>]+>/g, ''))
const groupsOf = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[1])

/**
 * 案内のページ html が、原稿の写し guide をそのまま描いているか。
 * @param {{ html: string, guide: string }} input
 * @returns {string[]} 外れた物の文 (空 = 合格)
 */
export function guidePageProblems({ html, guide }) {
	const problems = []
	const expect = (ok, problem) => {
		if (!ok) problems.push(problem)
	}
	const { headings, subheadings, blocks, tables } = readGuide(guide)

	expect(html.includes('href="/docs/api/reference/"'), '仕様書へのリンクが無い')
	const sections = groupsOf(html, /<section id="([^"]*)"/g)
	expect(isDeepStrictEqual(sections, SECTION_IDS), `節の id が決めた並びと違う: ${sections.join(' ')}`)
	const ids = groupsOf(html, /\sid="([^"]*)"/g)
	const repeated = ids.filter((id, i) => ids.indexOf(id) !== i)
	expect(repeated.length === 0, `id が重なっている: ${repeated.join(' ')}`)
	const titles = groupsOf(html, /<section id="[^"]*"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>/g).map(textOf)
	expect(isDeepStrictEqual(titles.slice(0, -1), headings), '節の見出しが写しと違う')
	const guideHtml = html.slice(html.indexOf('<section id="'), html.indexOf('<section id="reference"'))
	const subtitles = groupsOf(guideHtml, /<h3[^>]*>([\s\S]*?)<\/h3>/g).map(textOf)
	expect(isDeepStrictEqual(subtitles, subheadings.map((title) => title.replaceAll('`', ''))), '小見出しが写しと違う')
	const links = groupsOf(guideHtml, /(<a\s[^>]*href="https:[^>]*>)/g)
	expect(links.every((link) => link.includes('rel="noopener noreferrer"')), '外へのリンクに rel が無い')

	const codes = groupsOf(html, /<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g)
	const plain = codes.map((code) => unescapeHtml(code).replace(/\n$/, ''))
	expect(isDeepStrictEqual(plain, blocks), `コードの塊が写しと違う (ページ ${codes.length} 個 / 写し ${blocks.length} 個)`)
	// 戻した後の比べだけでは、エスケープの漏れを見逃す
	expect(!codes.some((code) => code.includes('<')), 'コードの塊の中に、エスケープしていない < が在る')
	const tableCount = groupsOf(html, /<(table)\b/g).length
	expect(tableCount === tables, `表の数が写しと違う (ページ ${tableCount} / 写し ${tables})`)
	expect(!/(?<!<div class="scroll-x">)<table\b/.test(html), '横に動く枠に入っていない表が在る')

	const visible = textOf(html.replace(/<(pre|script|style)\b[\s\S]*?<\/\1>/g, ''))
	for (const mark of LEFTOVERS) expect(!visible.includes(mark), `描き残しが在る: ${mark}`)

	const places = [...plain, ...groupsOf(html, /\s[\w:-]+="([^"]*)"/g)].join('\n')
	expect(!/localhost|::1|0\.0\.0\.0/i.test(places), 'コードか属性に、127.0.0.1 でない手元の宛先が在る')
	expect(!/127\.0\.0\.1:(?!33376(?!\d))/.test(html), '127.0.0.1 のポートが 33376 でない')
	expect(!TOKEN_VALUE.test(html), 'トークンの値の形の文字列が在る')
	return problems
}

function checkCopy(ctx, record) {
	if (!ctx.exists(OUT_REL)) return isBuilt(ctx) ? [`${OUT_REL}: 仕様書の写しが出力に無い`] : []
	if (isVerifiedGeneratedCopy(OUT_REL, readFileSync(join(ctx.siteDir, OUT_REL)), record)) return []
	return [`${OUT_REL}: 出力のパスか sha256 が、写しの記録と一致しない`]
}

function checkGuides(ctx, record) {
	const recorded = new Set(record.guides?.map(({ output }) => output))
	return GUIDE_PAGES.filter(({ guide }) => recorded.has(guide)).flatMap(({ page, guide }) => {
		if (!ctx.exists(page)) return isBuilt(ctx) ? [`${page}: 案内のページが出力に無い`] : []
		const problems = guidePageProblems({ html: ctx.read(page), guide: readFileSync(join(ctx.root, guide), 'utf8') })
		return problems.map((problem) => `${page}: ${problem}`)
	})
}

export default function check(ctx) {
	const record = readCopyRecord(ctx.root)
	return record ? [...checkCopy(ctx, record), ...checkGuides(ctx, record)] : []
}
