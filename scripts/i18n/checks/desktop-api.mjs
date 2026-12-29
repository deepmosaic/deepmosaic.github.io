// デスクトップ API の仕様書の写しが、ビルド出力にそのまま出ていることの検査 (check-site のモジュール)。
//
//   - 記録 (scripts/desktop-api/reference.source.json) が在るとき: _site に写しが在り、生のバイトの sha256 が記録と一致する
//   - 記録の無い根では何もしない。写しが無いことは、ほかの検査の模型 (トップが canonical を持たない) では数えない (checks/complete.mjs と同じ線引き)

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { OUT_REL } from '../../desktop-api/sync-reference.mjs'
import { isVerifiedGeneratedCopy, readCopyRecord } from './public.mjs'

/** ja のトップがレイアウトを通っている (= 本物のビルド出力) か。 */
const isBuilt = (ctx) => ctx.exists('index.html') && /<link rel="canonical"/.test(ctx.read('index.html'))

export default function check(ctx) {
	const record = readCopyRecord(ctx.root)
	if (!record) return []
	if (!ctx.exists(OUT_REL)) return isBuilt(ctx) ? [`${OUT_REL}: 仕様書の写しが出力に無い`] : []
	if (isVerifiedGeneratedCopy(OUT_REL, readFileSync(join(ctx.siteDir, OUT_REL)), record)) return []
	return [`${OUT_REL}: 出力のパスか sha256 が、写しの記録と一致しない`]
}
