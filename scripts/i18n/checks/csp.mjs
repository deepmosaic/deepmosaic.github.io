// Content-Security-Policy (meta) と外部の資源の SRI の検査 (check-site のモジュール)。ビルドの出力 (_site) を読む。
//
//   - 対象は canonical を持つページ (= layout を通ったページ)。
//   - CSP の meta がちょうど 1 つで、最初の <script>・<link> より前にある (方針の正は `_data/csp.yml`、組むのは `_includes/csp-meta.html`)。
//   - 方針: script-src に 'unsafe-inline' / 'unsafe-eval' が無い。object-src 'none'。base-uri がある。
//     frame-ancestors は meta では効かないので書かない (応答ヘッダで付ける)。
//   - 実行される inline の <script> (type が無いか JavaScript) の sha256 が script-src にある。
//   - 外部の資源 (script・stylesheet・img・video/audio/source・iframe) の送り元が当たる指示 (無ければ default-src) で許されている。
//   - 版を固定した外部の script / stylesheet (DYNAMIC_HOSTS 以外) は integrity (sha384 / sha512) と crossorigin="anonymous" を持つ。
//     DYNAMIC_HOSTS は配布元が同じ URL の中身を差し替える物 (計測・Turnstile) で、SRI を付けると壊れる。
//   - http:// の参照・inline のイベント (on*=)・javascript: の URL が無い (どれも CSP の下で動かないか、混在の内容になる)。

import { createHash } from 'node:crypto'

const SELF_ORIGIN = 'https://www.deepmosaic.co.jp'
const DYNAMIC_HOSTS = new Set(['www.googletagmanager.com', 'static.cloudflareinsights.com', 'challenges.cloudflare.com'])
const META_RE = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/gi
const EXEC_TYPES = /^(?:module|text\/javascript|application\/javascript)$/i

const decode = (s) =>
	s
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&#x27;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')

const attrOf = (tag, name) => {
	const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
	return m ? decode(m[1] ?? m[2]) : null
}

/** CSP の文字列 → Map<指示, 源の配列> (最初に出た指示だけを採る。ブラウザと同じ) */
export function parsePolicy(text) {
	const out = new Map()
	for (const part of text.split(';')) {
		const [name, ...sources] = part.trim().split(/\s+/)
		if (!name) continue
		const key = name.toLowerCase()
		if (!out.has(key)) out.set(key, sources)
	}
	return out
}

/** 1 つの源の式が URL を許すか (scheme・'self'・ホスト・`*.` の前方一致だけを扱う。パスの源は使わない) */
function sourceMatches(source, url) {
	if (source === "'self'") return url.origin === SELF_ORIGIN
	if (/^[a-z][a-z0-9+.-]*:$/i.test(source)) return url.protocol === source.toLowerCase()
	const m = source.match(/^(https?):\/\/(\*\.)?([^/:]+)\/?$/i)
	if (!m) return false
	if (url.protocol !== `${m[1].toLowerCase()}:`) return false
	const host = m[3].toLowerCase()
	return m[2] ? url.hostname.endsWith(`.${host}`) : url.hostname === host
}

/** 方針が指示 (無ければ default-src) で URL を許すか。相対の URL はサイトの origin として見る */
export function allows(policy, directive, rawUrl) {
	const sources = policy.get(directive) ?? policy.get('default-src') ?? []
	let url
	try {
		url = new URL(rawUrl, `${SELF_ORIGIN}/`)
	} catch {
		return false
	}
	return sources.some((s) => sourceMatches(s, url))
}

const isExternal = (u) => /^(?:https?:)?\/\//i.test(u)
const hashOf = (body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`

function checkPolicy(rel, policy) {
	const errors = []
	const script = policy.get('script-src') ?? policy.get('default-src') ?? []
	for (const bad of ["'unsafe-inline'", "'unsafe-eval'", '*']) {
		if (script.includes(bad)) errors.push(`${rel}: script-src に ${bad} がある`)
	}
	if ((policy.get('object-src') ?? []).join(' ') !== "'none'") errors.push(`${rel}: object-src が 'none' でない`)
	if (!policy.has('base-uri')) errors.push(`${rel}: base-uri が無い`)
	if (policy.has('frame-ancestors')) errors.push(`${rel}: frame-ancestors は meta では効かない (応答ヘッダで付ける)`)
	return errors
}

/** 要素の資源 → [指示, URL] の配列 */
function resourcesOf(html) {
	const out = []
	for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
		const src = attrOf(m[0], 'src')
		if (src) out.push(['script-src', src, m[0]])
	}
	for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
		const relAttr = (attrOf(m[0], 'rel') ?? '').toLowerCase().split(/\s+/)
		const href = attrOf(m[0], 'href')
		if (href && relAttr.includes('stylesheet')) out.push(['style-src', href, m[0]])
	}
	const media = [
		['img', 'src', 'img-src'],
		['video', 'src', 'media-src'],
		['video', 'poster', 'img-src'],
		['audio', 'src', 'media-src'],
		['source', 'src', 'media-src'],
		['iframe', 'src', 'frame-src'],
	]
	for (const [tag, attr, directive] of media) {
		for (const m of html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'))) {
			const v = attrOf(m[0], attr)
			if (v) out.push([directive, v, m[0]])
		}
	}
	return out
}

function checkSri(rel, directive, url, tag) {
	if (!isExternal(url) || (directive !== 'script-src' && directive !== 'style-src')) return []
	const host = new URL(url, `${SELF_ORIGIN}/`).hostname
	if (DYNAMIC_HOSTS.has(host)) return []
	const errors = []
	if (!/^sha(?:384|512)-[A-Za-z0-9+/]+=*$/.test(attrOf(tag, 'integrity') ?? '')) errors.push(`${rel}: 外部の資源 ${url} に integrity (sha384) が無い`)
	if (attrOf(tag, 'crossorigin') !== 'anonymous') errors.push(`${rel}: 外部の資源 ${url} に crossorigin="anonymous" が無い`)
	return errors
}

/** 1 ページの検査。エラーの文の配列を返す */
export function checkPage(rel, html) {
	const metas = [...html.matchAll(META_RE)]
	if (metas.length === 0) return [`${rel}: Content-Security-Policy の meta が無い`]
	if (metas.length > 1) return [`${rel}: Content-Security-Policy の meta が 2 つ以上ある`]
	const errors = []
	const at = metas[0].index
	const firstRes = html.search(/<(?:script|link)\b/i)
	if (firstRes !== -1 && firstRes < at) errors.push(`${rel}: CSP の meta が最初の <script> / <link> より後ろにある`)
	const policy = parsePolicy(decode(metas[0][1]))
	errors.push(...checkPolicy(rel, policy))

	const scriptSrc = policy.get('script-src') ?? policy.get('default-src') ?? []
	for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
		if (attrOf(`<x${m[1]}>`, 'src') !== null) continue
		const type = attrOf(`<x${m[1]}>`, 'type')
		if (type !== null && !EXEC_TYPES.test(type)) continue
		const h = hashOf(m[2])
		if (!scriptSrc.includes(h)) errors.push(`${rel}: inline の script の hash ${h} が script-src に無い: ${m[2].trim().slice(0, 60)}`)
	}
	for (const [directive, url, tag] of resourcesOf(html)) {
		if (/^http:\/\//i.test(url)) continue
		if (!allows(policy, directive, url)) errors.push(`${rel}: ${url} が ${directive} で許されていない`)
		errors.push(...checkSri(rel, directive, url, tag))
	}
	for (const m of html.matchAll(/\s(?:src|href|poster|action|srcset)\s*=\s*["']http:\/\/[^"']*/gi)) {
		errors.push(`${rel}: http:// の参照がある: ${m[0].trim()}`)
	}
	const tags = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script>').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '<style>')
	for (const m of tags.matchAll(/<[a-z][a-z0-9-]*\b[^>]*\son[a-z]+\s*=\s*["'][^>]*>/gi)) {
		errors.push(`${rel}: inline のイベント (on*=) がある (CSP の下で動かない): ${m[0].slice(0, 80)}`)
	}
	for (const m of tags.matchAll(/\s(?:href|src|action)\s*=\s*["']\s*javascript:/gi)) {
		errors.push(`${rel}: javascript: の URL がある (CSP の下で動かない): ${m[0].trim()}`)
	}
	return errors
}

const isBuilt = (html) => /<link rel="canonical"/.test(html)

export default function check(ctx) {
	const errors = []
	for (const rel of ctx.listHtml()) {
		const html = ctx.read(rel)
		if (!isBuilt(html)) continue
		errors.push(...checkPage(rel, html))
	}
	return errors
}
