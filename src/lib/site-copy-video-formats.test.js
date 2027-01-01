// 読み込める動画の形式の一覧が、3 言語の使い方・動作環境・トップの数で同じことを確かめる。
//
// 実行: npm test (node --test)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

// アプリが開ける拡張子
const FORMATS = [
	'mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'ts', 'm2ts', 'mts',
	'm4v', 'mpg', 'mpeg', '3gp', '3g2', 'mod',
]
const splitList = (s) => s.split('/').map((x) => x.trim().toLowerCase())

test('使い方の対応形式は 3 言語とも同じ一覧で、暗号化された録画を読み込めないことを書く', () => {
	const cases = [
		['_includes/docs/03-detect.html', /<b>対応形式<\/b>：([^（]+)（/, /一部のテレビの録画/, /暗号化されている録画は読み込めません/],
		['_includes/docs/en/03-detect.html', /<b>Supported formats<\/b>: ([^(]+) \(/, /some TV recordings/, /Encrypted recordings can't be loaded/],
		['_includes/docs/zh-tw/03-detect.html', /<b>支援的格式<\/b>：([^（]+)（/, /部分電視錄影/, /已加密的錄影無法載入/],
	]
	for (const [rel, list, tv, encrypted] of cases) {
		const html = read(rel)
		const m = html.match(list)
		assert.ok(m, `${rel}: 対応形式の一覧が無い`)
		assert.deepEqual(splitList(m[1]), FORMATS, rel)
		assert.match(html, tv, rel)
		assert.match(html, encrypted, rel)
	}
})

test('動作環境の「読み込み」の形式は 3 言語とも使い方と同じ一覧', () => {
	for (const rel of ['_data/spec.yml', '_data/l10n/en/spec.yml', '_data/l10n/zh-tw/spec.yml']) {
		const m = read(rel).match(/^formats:\r?\n\s+- key: .*\r?\n\s+val: "([^"]+)"/m)
		assert.ok(m, `${rel}: formats の 1 行目が無い`)
		assert.deepEqual(splitList(m[1]), FORMATS, rel)
	}
})

test('トップの対応フォーマットの数は一覧の数と同じ', () => {
	const n = FORMATS.length
	assert.ok(read('_data/site.yml').includes(`- value: "${n} 形式"`), 'ja')
	assert.ok(read('en/index.html').includes(`|${n} formats|`), 'en')
	assert.ok(read('zh-tw/index.html').includes(`|${n} 種格式|`), 'zh-tw')
})
