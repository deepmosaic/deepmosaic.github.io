// ビルド出力 (_site) の全 HTML に HTML コメント (`<!-- … -->`) が無いことの検査 (check-site のモジュール)。
//
//   - 許すのは条件付きコメント (`<!--[if …]>` と `<![endif]-->`) だけ。
//   - 道具が作った写し 1 本 (記録と sha256 が一致する物) だけは見ない。手で直せば例外が外れる。
//   - ページのソースの説明は出力に出ない Liquid のコメントに書く。
//   - 純ロジック (findHtmlComments) は src/lib/public-repo.test.js が検査する。

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { RECORD_REL } from '../../desktop-api/sync-reference.mjs'

/** デスクトップ API の仕様書の写しの記録。根が渡されない・記録のファイルが無いなら null。 */
export function readCopyRecord(root) {
	const file = root ? join(root, RECORD_REL) : null
	return file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
}

/** 記録に書かれた写しそのものか (パスと、生のバイトの sha256 の両方が記録と一致する)。 */
export function isVerifiedGeneratedCopy(rel, bytes, record) {
	const output = record?.output
	return output?.path === rel && output.sha256 === createHash('sha256').update(bytes).digest('hex')
}

/** 許す HTML コメント (条件付きコメント)。 */
const ALLOWED = [/^<!--\[if\b/i, /^<!\[endif\]-->/i]

/** 1 行に詰めた短い抜き書き。 */
const excerpt = (s) => s.replace(/\s+/g, ' ').slice(0, 60)

/**
 * HTML の中の、許していない HTML コメントの一覧。
 * @param {string} html
 * @returns {{ index: number, text: string }[]}
 */
export function findHtmlComments(html) {
	const out = []
	const re = /<!--[\s\S]*?(?:-->|$)/g
	let m
	while ((m = re.exec(html))) {
		if (ALLOWED.some((a) => a.test(m[0]))) continue
		out.push({ index: m.index, text: m[0] })
	}
	return out
}

export default function check(ctx) {
	const errors = []
	const record = readCopyRecord(ctx.root)
	for (const rel of ctx.listHtml('')) {
		if (record && isVerifiedGeneratedCopy(rel, readFileSync(join(ctx.siteDir, rel)), record)) continue
		for (const c of findHtmlComments(ctx.read(rel))) {
			errors.push(`${rel}: HTML コメントが出力に残っている: ${excerpt(c.text)}`)
		}
	}
	return errors
}
