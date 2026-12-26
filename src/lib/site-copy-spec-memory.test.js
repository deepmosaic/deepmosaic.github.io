// 動作環境のメモリの値の回帰テスト (動作環境の表・JSON-LD の softwareRequirements・docs の #spec の 3 言語)。
//
//   node --test src/lib/site-copy-spec-memory.test.js
//
//   - メモリは「16GB（32GB以上推奨）」。英中は同じ値をその言語の書き方 (空白・括弧) で書く。
//   - 古い値 (8GB 以上・16GB 推奨) はどこにも残らない。llms-full.txt は `_data/spec.yml` の windows から作るので、データだけを見る。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

/** [ファイル, 新しい値の行が含む文] (表・JSON-LD・docs の 3 言語) */
const MEMORY_LINES = [
	['_data/spec.yml', '    val: "16GB（32GB以上推奨）"'],
	['_data/l10n/en/spec.yml', '    val: "16 GB (32 GB or more recommended)"'],
	['_data/l10n/zh-tw/spec.yml', '    val: "16 GB（建議 32 GB 以上）"'],
	['_data/entity.yml', '、メモリ 16GB（32GB以上推奨）、'],
	['_data/l10n/en/entity.yml', ', 16 GB of memory (32 GB or more recommended), '],
	['_data/l10n/zh-tw/entity.yml', '、記憶體 16 GB（建議 32 GB 以上）、'],
	['_includes/docs/06-ops.html', '<li>メモリ: 16GB（32GB以上推奨）</li>'],
	['_includes/docs/en/06-ops.html', '<li>Memory: 16GB (32GB or more recommended)</li>'],
	['_includes/docs/zh-tw/06-ops.html', '<li>記憶體：16GB（建議 32GB 以上）</li>'],
]

/** 古い値の書き方 (ja・en・zh-tw、空白の有無を問わない) */
const OLD_MEMORY = /8 ?GB ?以上（16 ?GB ?推奨）|8 ?GB or more( of memory)? \(16 ?GB recommended\)|8 ?GB 以上（建議 16 ?GB）/

test('メモリ: 表・JSON-LD・docs の 3 言語が 16GB（32GB以上推奨）', () => {
	for (const [rel, line] of MEMORY_LINES) {
		const src = read(rel)
		assert.equal(src.split(line).length - 1, 1, `${rel}: 「${line}」がちょうど 1 つでない`)
		assert.doesNotMatch(src, OLD_MEMORY, `${rel}: 古いメモリの値が残っている`)
	}
})

test('メモリ: 古い値の検出の陽性対照と陰性対照', () => {
	for (const old of ['8GB 以上（16GB 推奨）', '8GB以上（16GB推奨）', '8 GB or more (16 GB recommended)', '8 GB or more of memory (16 GB recommended)', '8GB or more (16GB recommended)', '8 GB 以上（建議 16 GB）', '8GB 以上（建議 16GB）']) {
		assert.match(old, OLD_MEMORY, old)
	}
	for (const now of MEMORY_LINES.map(([, line]) => line)) assert.doesNotMatch(now, OLD_MEMORY, now)
})
