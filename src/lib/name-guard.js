// 公開ページに出さない名前の検査の部品 (node テスト用。ブラウザには読み込まない)。
//
// 出さない名前の一覧は、ソースに名前そのものを書かず、sha256 の先頭 16 桁で持つ。
// 検査は本文の部分文字列のハッシュを一覧と突き合わせ、当たった本文の文字列を返す。
//
//   - words : 英数字の連なりの先頭から始まり、後ろが英数字でない語 (正規表現の (?<![A-Za-z0-9])語(?![A-Za-z0-9]) と同じ)
//   - starts: 英数字の連なりの先頭から始まる語 (後ろは問わない。\b語と同じ)
//   - parts : 部分文字列 (後ろも前も問わない)。既定では空白を含まない ASCII の連なりの中を見る
//   - plurals: words の後ろに s・es の付いた形も当てる
//   - ignoreCase: 本文を小文字にそろえて比べる (一覧は小文字の値のハッシュで持つ)
//
// 一覧を足すときは nameHash('<名前>') の値を足す。

import { createHash } from 'node:crypto'

/** 名前のハッシュ (sha256 の先頭 16 桁)。 */
export const nameHash = (s) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 16)

/** words / starts で見る語の長さの上限 (文字数)。 */
export const MAX_LEN = 32
const ALNUM = /[A-Za-z0-9]/

/**
 * 本文の中で規則に当たった文字列 (本文のまま) を、出てきた順に重ねずに返す。無ければ空の配列。
 * @param {string} text
 * @param {{ words?: string[], starts?: string[], parts?: string[], ignoreCase?: boolean, plurals?: boolean, lengths?: number[], ascii?: boolean }} rule
 * @returns {string[]}
 */
export function findNames(text, rule) {
	const t = rule.ignoreCase ? text.toLowerCase() : text
	const words = new Set(rule.words ?? [])
	const starts = new Set(rule.starts ?? [])
	const parts = new Set(rule.parts ?? [])
	const ends = rule.plurals ? ['', 's', 'es'] : ['']
	const hits = new Set()

	if (words.size || starts.size) {
		for (const m of t.matchAll(/[A-Za-z0-9]+/g)) {
			const i = m.index
			for (let len = 1; len <= MAX_LEN && i + len <= t.length; len++) {
				const h = nameHash(t.slice(i, i + len))
				if (starts.has(h)) hits.add(text.slice(i, i + len))
				if (!words.has(h)) continue
				const end = ends.find((suffix) => t.startsWith(suffix, i + len) && !ALNUM.test(t[i + len + suffix.length] ?? ''))
				if (end !== undefined) hits.add(text.slice(i, i + len + end.length))
			}
		}
	}

	if (parts.size) {
		const lengths = rule.lengths ?? Array.from({ length: MAX_LEN - 1 }, (_, k) => k + 2)
		const runs = rule.ascii === false ? [{ 0: t, index: 0 }] : t.matchAll(/[\x21-\x7e]+/g)
		for (const m of runs) {
			const run = m[0]
			for (const len of lengths) {
				for (let i = 0; i + len <= run.length; i++) {
					if (parts.has(nameHash(run.slice(i, i + len)))) hits.add(text.slice(m.index + i, m.index + i + len))
				}
			}
		}
	}
	return [...hits]
}

/** 製品の docs に書かない技術名・部品名・他社の製品名 (英数字に挟まれていないときだけ当たる)。 */
export const TECH_NAMES = Object.freeze({
	words: ['d9aa89fdd15ad5c4', '5ece526b2e72c2e5', '039af0d3ec45ea58', '8eeceae1fd9f7aad', 'd19b2ae00a5691e5', '5bcae7b30ba71e06', 'dcc9be2679d9e1a4', 'ab78d989ee72589c', 'c4d058eb49698a3f', '297a7a1fd8e237a8', '984965b2b1909800', '4002db391171d35f', '1b166e2a7fb0fd86', '4bec5a51a3d35e53', '336154bf67f765f8', '01aef669208c8a9c', '6763d40714d58386', 'f0fdc5831b885e96', '6862fa01d6f0bc4c', 'a16a695ef6f7b739', 'd1c72f226cafdcc4', 'e6910bd404b0f318', 'ae59881901283088', '30a1b6c40b7cb854', '6a90da527efd9938', 'd4389744f9ff9f99', 'f2164b12c4391939', '306552499b8ead05', '5fe08838de86ca0d', 'af8c51f3193d187c', '2aa25afbb0678958', '16b35e94be9a7980', 'aaf7bfa89603addc', '1281d47940eac2b3', 'f7acc24c4bf5445a', '5a1aed53eef4e6f5', 'e3fd232721785e52', 'be831db56b1ebbb7', '99f26510712ec61b', 'cea42d914233a4c0', 'f223faa96f229162', '70eb489c966bfbe6', 'b8f4e54cebf8bfba', '26cfd0a87801785f', 'ca4fd9296c6521b6'],
})

/**
 * デスクトップ API の仕様と案内に書かない名前 (大文字と小文字を区別しない。findApiNames で当てる)。
 * 正はアプリのリポの一覧で、同じである事は scripts/desktop-api/sync-reference.mjs が見る。
 * lengths は parts の実際の長さの全部 (書き落とすと、その長さの語を見逃す)。
 */
export const API_NAMES = Object.freeze({
	words: ['521fe5c9ece1aa1f', 'af7119dc678b14ec', '18640e38f277a2b6', 'db77fd01af957221', 'f2431f0e4937e8e5', 'f3ab2455ff84f5c9', 'a8b620481b31877e', '3ba333ee59649f64', '4c63518c88e00a23', 'a732191f45050f9d', '39a039d74ea2de3d', '1dc72ec46cc96791', '5592a2b692119531', '8273ef957736e504', 'b2e9ae13612fe1f5', '6bdd2fa195ea3b52', 'e96e02d8e47f2a7c', 'a33beaec9c1f9ec6', '12ef11821e043e83', 'c190acbb15784cad', '8c4c8c81372bde0a', '6de1be36afd7a16d', 'ef260e9aa3c673af', 'ed9f6f25068608ef', '10e08a419e850eba', '925733dafd743699', '81dd6b775afcccb6', 'fe14010b4fe83303', '17f29b073143d8cd', 'a530c507fd893f52', '3142f9a88c772e06', 'd04b98f48e8f8bcc', 'ea42cfa102bd7aac', '6271c8fd4f20fbe3', 'b31639aabf9b8ce4', '336154bf67f765f8', 'dcb11e46de2df8c0', '6321f1822774b60e', '1bc983b160096530', '72a6931ca1e44e37', '154e106bc594cfa8', '3a7bd3e2360a3d29', '769406d282e1a122', '3c8cab8b47d6d0ac', 'fb52e27b25865aa0', '6f851dc660025ec0', '748be63c87c9fad2', 'e4225382969de14b', 'c3af9e0c5437bc0b', '33988513bf9edb3a', '9e75ad55f1a65657', '983848b329fd50bb', 'ab51ec4be0ec2f8b', '7038722a0c397d2f', '3549b0028b75d981', '9372c470eeadd5ec', '08e45e15ed6ceea5', '870dc23d21836b97', 'c5df50f999eb649a', 'd156d18acaf1a6e6', 'c49fea7425fa7f86', '8a85cf5fe1c123ef', '5acf0af26f611771', '96d2a0a315ebbc3b', '7deaeafc3c8569e3', '410e449e07fa5016', 'c8309410b3bfa237', '5cd37cabfabd432a', '3eb1f6e329921c82', '21847915c7afb0a5', '571e9cffbe056476', '8e7fbcb09aac2be4', '625a8ab97f873a14', 'a3f32ed5a974ac9f', '1720b5bf165cebe2', 'f1a3b8bf53cda3c7'],
	parts: ['6763d40714d58386', 'dea5bf8d86366a0b', '8b53494ebeea2f0a', 'e636c973d999a634', '81bd03474eec0c87', 'e92b61933192be76', 'ef5e4a0c166aced4', '7ecf0bc3f893ac54', '87e93f89f2be0db3', '311fe3feed16b9cd', '6862fa01d6f0bc4c', 'd1c72f226cafdcc4', '5903091fca10f1af', 'af5fd9fe161f2737', '66803d39190ef40e', '14f100762da8799d', 'cc442e845a2258d1', 'ea2ebcbc108269c7', '0acd18246f16d696', '89d04a3022a579ed', 'eefb035e92f17a66', '0cd8666848bf286d', '238bc7b5d6148866', '28cc68bd6dffcb1f', '5c6a45cb4596d6bd', '434de5e6a47f9475', 'bf8bf58db8b3ffd5', '4d7594e57f7d03f3', 'd9082bdcf7eaf584', '2bed2032ed3d8300', '738e22f0acab814c', '2da991caad2b262f', '6c8b4535ccc87f19', '16091175048ac601', '84835dec78e898d6', '0cf6855c1a3c323b', '8d03b9394c6c28c6', '34e01767a93f2077', 'f4d102fec0cb6189', 'cd4eb37cdde4ea13', '81e1d8baedf38397', '2d9d8a597e84dd39', '6d7b42494c6fb83f', '9d3e5dd7943367ea', 'aafaedbcd3224784', 'e30d23049c0ea9ff', 'a442f6fbea6cc86e', '6577a7848935264e', 'd354caf95d3e6516', 'c2d66755e6d0b42f', '7ada3cb954611466', 'e8795e623be803af', 'cebea885ef40f295', 'd6788f923112b00d', '7fde9c43d3d753c8', '6e5221b9d24ce1e8', 'fc6d1085cf1e4f3f', '0956cb3164a2c8aa', '9b085649ac73a164'],
	lengths: [4, 5, 6, 7, 8, 9, 10, 11, 12, 17],
	ignoreCase: true,
})

/** 名前で書く実体参照 (ここに無い名前は戻さない)。 */
const NAMED_REFS = new Map([
	['amp', '&'],
	['lt', '<'],
	['gt', '>'],
	['quot', '"'],
	['apos', "'"],
	['nbsp', ' '],
	['shy', '\u00ad'],
	['zwnj', '\u200c'],
	['zwj', '\u200d'],
])
const REFERENCE = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-z]+));/g
const INVISIBLE = /\u034f|[\u180b-\u180e]|[\ufe00-\ufe0f]|[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g

/** 文字の番号を文字に戻す (文字にならない番号は、元の書き方のまま)。 */
function charOf(code, source) {
	const isChar = code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
	return isChar ? String.fromCodePoint(code) : source
}

/** 目に見える形にそろえる: 実体参照を 1 回だけ戻し、見えない文字を除き、全角の英数字と空白を半角にする。 */
export function visibleText(text) {
	return text
		.replace(REFERENCE, (source, decimal, hex, name) => {
			if (name) return NAMED_REFS.get(name) ?? source
			return charOf(decimal ? Number(decimal) : Number.parseInt(hex, 16), source)
		})
		.replace(INVISIBLE, '')
		.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
		.replaceAll('\u3000', ' ')
}

/** 英数字以外の連なりを空白 1 つにする。 */
const flatName = (text) => text.replace(/[^A-Za-z0-9]+/g, ' ').trim()
const splitCamel = (text) => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
const splitAcronym = (text) => text.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')

/** つないだ名前を空白で区切った形にする (`useSample`・`use_sample` → `use Sample`・`use sample`)。 */
export const spacedName = (text) => flatName(splitCamel(text))

/**
 * 項目・型・値の名前としてつないで書いた物も含めて、当たった文字列を重ねずに返す。無ければ空の配列。
 * そろえ方と分け方はアプリのリポの検査 (scripts/lib/local-api-internal-words.mjs) と同じにする: 見える形にそろえ、
 * 語は、つないだまま・大文字の境で切った形・略語の後ろでも切った形の 3 通りで、複数形 (s・es) も見る。
 * words の当たりは、空白で区切った後の形で返る。
 * @param {string} text
 * @param {{ words: string[], parts: string[], lengths: number[], ignoreCase?: boolean }} rule
 * @returns {string[]}
 */
export function findApiNames(text, { words, parts, lengths, ignoreCase } = API_NAMES) {
	const visible = visibleText(text)
	// 途中に大文字の在る 1 語の名前は、大文字で切ると見逃す
	const forms = new Set([spacedName(visible), flatName(visible), flatName(splitAcronym(splitCamel(visible)))])
	return [
		...new Set([
			...[...forms].flatMap((form) => findNames(form, { words, ignoreCase, plurals: true })),
			...findNames(visible, { parts, lengths, ignoreCase }),
		]),
	]
}

/** 法務のページに書かない外部のサービスの名前 (部分文字列で当たる)。 */
export const SERVICE_NAMES = Object.freeze({
	parts: ['fe7ceb7816ed0e35', 'f9191531404c4016', '2e5576f58d325a4a', '961a6062ba1ba2d8', '5ece526b2e72c2e5', 'f911e414cf6bdfc5', '16e18c23bebe2425'],
})

/** 動作記録・エラー診断の説明に書かない保存先・サービスの名前。 */
export const LOG_SERVICE_NAMES = Object.freeze({
	words: ['d653b016db1da8f5'],
	parts: ['5ece526b2e72c2e5', 'f9191531404c4016', 'fe7ceb7816ed0e35'],
})

/** 端末の記録の説明に書かない保存の仕組みの名前 (大文字と小文字を区別しない)。 */
export const STORE_NAMES = Object.freeze({
	parts: ['4d7594e57f7d03f3', '9c22a8bd957378ed', '28a69e91d724eeec', '6ed542ad4783f0b1', '5d5b09f6dcb2d53a', 'e30d23049c0ea9ff'],
	ignoreCase: true,
})

/** モザイクの精緻化のモデルの名前 (大文字と小文字を区別しない語)。 */
export const MODEL_NAMES = Object.freeze({
	words: ['e96e02d8e47f2a7c'],
	starts: ['a33beaec9c1f9ec6', 'f89cbb1d56ccedd9', '769406d282e1a122'],
	ignoreCase: true,
})

/** モデルの名前の略号 (大文字の部分文字列)。 */
export const MODEL_ABBR = Object.freeze({ parts: ['be831db56b1ebbb7'] })

/** 使用許諾契約書に書かない部品の呼び方。 */
export const PART_NAMES = Object.freeze({ parts: ['fc52bb8897af4264'], lengths: [5], ascii: false })

/**
 * アセットのパスの中で、区切り (先頭・/・_・-) の後に始まり、数字・_・.・- が続く英字の語のうち、
 * モデルの名前に当たるもの (例: `<名前>_1.webp`・`<名前>2-…`)。無ければ空の配列。
 * @param {string} path
 */
export function assetModelHits(path) {
	const out = []
	for (const m of path.matchAll(/(?:^|[/_-])([a-z]+)(?=[\d_.-])/gi)) {
		if (MODEL_NAMES.words.includes(nameHash(m[1].toLowerCase()))) out.push(m[1])
	}
	return out
}
