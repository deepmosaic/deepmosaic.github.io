# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

DeepMosaic 公式サイト。Jekyll ベースの静的サイト (GitHub Pages 配信)。製品紹介、ドキュメント、価格、企業情報、ダウンロードページを含む。

## 公開リポの決まり

このリポは公開されている (master への push がサイトの公開)。

- ページのソースに HTML コメント (`<!-- -->`) を残さない。出力に出ない説明が要るときは、部品の使い方だけを Liquid のコメントに書く。出力の HTML コメントは `node scripts/i18n/check-site.mjs _site` の `checks/public.mjs` (CI の Verify build output) が、ページのソースのものは `npm test` の `src/lib/public-repo.test.js` が止める。
- このリポに置くのはサイトのソース・検査・道具だけ。作業の記録は置かない (`docs_draft/` を作らない。`src/lib/public-repo.test.js` が追跡しているファイルを見る)。
- `public: false` のプランは、金額の欄 (`price`・`price_display`・`price_incl_display`・`price_unit`) を `_data/plans.yml` に持たない。データは `npm test` の `src/lib/plan-visibility.test.js` が、出力の `data-plans` に公開でないプランが載らないことは `checks/plan-visibility.mjs` が止める。
- Enterprise (お見積りで契約するプラン、`quote_label` あり) は料金カードにアカウント単価 (`price` ほかの金額の欄) と維持管理費用の注記 (`price_note`) を出す。試算 (ROI 計算機) は金額を出さずにお見積りの案内を出し、JSON-LD の AggregateOffer には含めない。
- 公開ページに出さない名前 (使っている部品・サービス・モデルの名前) の一覧は `src/lib/name-guard.js` に名前のハッシュで持つ (名前そのものをソースに書かない。足すときは `nameHash('<名前>')` の値を足す)。デスクトップ API の仕様書と案内の写しには `API_NAMES` も当てる (正はアプリのリポの `docs/local-api/internal-words.json` で、足すときは両方を直す)。語の当て方 (`findApiNames`) もアプリのリポの `scripts/lib/local-api-internal-words.mjs` と同じにする。
- コミットの文は何を変えたかだけを書く。
- テストのコメントは何を確かめるかだけを書く。

## Commands

フロントエンドは **2 段ビルド**。Vite が Tailwind CSS + Svelte アイランドを `assets/dist/app.{css,js}` に出力し、その後 Jekyll がサイトを生成する。**`npm run build` を先に実行してから** `jekyll build/serve` すること。

```bash
# 依存インストール (初回)
bundle install      # Ruby gem
npm install         # Node (Tailwind v4 / Svelte 5 / Vite)

# フロントエンドアセットをビルド (assets/dist/app.css, app.js)
npm run build

# ローカル dev server (port 4000) ※ 先に npm run build 済みであること
bundle exec jekyll serve

# 反復開発: 別ターミナルで Vite watch を回す
npm run dev         # = vite build --watch (assets/dist/ を保存時に再生成)

# 本番ビルド (出力: _site/)
npm run build && bundle exec jekyll build
```

> Windows では `jekyll serve --detach` は `fork()` 未実装のため不可。`--detach` を付けずに実行する。
> `assets/dist/` と `node_modules/` は gitignore 対象で CI で再生成される。`package-lock.json` はコミットする。

## Architecture

### ディレクトリ

| パス | 役割 |
|---|---|
| `_config.yml` | Jekyll 設定 (サイト全体) |
| `_layouts/` | テンプレート (`default.html`) |
| `_includes/` | パーツ (`header.html`, `footer.html`, `store-button.html`, `spec-table.html`) |
| `_data/` | YAML データ |
| `_data/lang/` | 言語の辞書 `ja.json` (変えない) / `en.json` / `zh-tw.json` (i18n、下の節) |
| `_data/l10n/` | 英中の部品・データの文 `<en\|zh-tw>/<name>.yml` |
| `_site/` | Jekyll ビルド出力 (gitignore 対象) |
| `src/` | フロントエンド source: `app.css` (Tailwind v4), `main.js`, `islands/*.svelte` (Svelte 5) |
| `assets/dist/` | Vite ビルド出力 `app.css` / `app.js` (gitignore 対象・CI 再生成) |
| `assets/` | css (`fonts.css` 等) / js / img / fonts / videos |
| `vite.config.js` / `package.json` | フロントエンドビルド設定 |
| `docs/` | ドキュメントページ |
| `company/` | 企業情報ページ |
| `price/` | 価格ページ |
| `index.html` / `404.html` | トップページ / 404 |
| `mosaic-removal.html` | `/mosaic-removal/`。「モザイク除去」誤認の封じ込めページ |
| `en/` / `zh-tw/` | 英語 / 繁体字中国語のページ (`/en/…`・`/zh-tw/…`。各 13 ファイル (404 と docs の 3 本を含む) を公開。front matter に `lang`・`source`・`source_hash` が必須) |
| `scripts/i18n/` | 多言語化の検査の道具 (ja-identity・check-site・parity・source_hash・docs-diff・用語集の写し)。公開しない |
| `CNAME` | カスタムドメイン |
| `BingSiteAuth.xml` / `sitemap.xml` / `robots.txt` | SEO |
| `llms.txt` / `llms-full.txt` | AI 向けのサイト概要 (`layout: null` 必須) |

### i18n

多言語化 (英中のページは公開済み。ヘッダー・フッター・ドロワーの言語の切り替えから行ける。ブラウザの言語による案内・自動のリダイレクト・選んだ言語の記憶は持たない)。**日本語が正本**で、英語と繁体字中国語 (台湾向け) の写しを置く。**ja のページの出力は 1 バイトも変えない** (ja-identity で検査。ja を意図して変える変更では基点を作り直す)。画面の文の規則の正はアプリのリポの文書。

- **URL**: ja は今のまま (`/`・`/price/` …)。英語は `/en/…`、繁体字は `/zh-tw/…`。対象は `/`・`/price/`・`/spec/`・`/subscribe/`・`/mosaic-removal/`・`/contact/`・`/enterprise/inquiry/`・`/join/`・`/company/about`・`/docs/`・`/docs/web/`・`/docs/api/`・`/404.html` (英中の 404 は `/en/404.html`・`/zh-tw/404.html`)。自動のリダイレクトはしない。
- **対象外 (日本語のページだけ)**: 法務 (`/company/{terms,privacy,cookie,eula,asct}`、`_data/legal.yml`)、`llms.txt` / `llms-full.txt` / `robots.txt`、`feed.xml`。英中のページからこれらへのリンクは日本語のページへ向け、`{% include ja-link.html … %}` で「日本語のページ」の印を付ける。docs は訳があるので、英中のページ (ヘッダー・フッター・本文) からは同じ言語の docs (`/en/docs/…`・`/zh-tw/docs/…`) へ普通のリンクで向ける (`checks/nav.mjs` が ja の `/docs` へのリンクを止める)。
- **`page.lang`**: ja は `_config.yml` の defaults (`path: ""` の `values` の `lang: ja`) で決まる。**英中のページは front matter に `lang: en` / `lang: zh-tw` を必ず書く**。`scope: { path: "en" }` の defaults は置かない (Jekyll の前方一致で `enterprise/` にも当たる)。英中のページの front matter は `lang`・`permalink` (`/en/` / `/zh-tw/` で始まる)・`ja_url`・`source` (元の ja のファイル)・`source_hash`・`title`・`seo_title`・`description` ほか ja と同じ値。
- **辞書**: `_data/lang/ja.json` は**変えない**。`_data/lang/{en,zh-tw}.json` は ja.json の全キーの訳 + 英中だけのキー (`url_prefix`・`json_ld_lang` など。ja では nil になるので `| default:` か ja の分岐で今の出力を保つ)。Liquid では `site.data.lang[page.lang]`・`site.data.l10n[page.lang].<name>` (ハイフンがあるので添字で引く)。
- **部品・データの文**: `_data/l10n/<en|zh-tw>/<name>.yml` に置く。数値・URL・コード・並びの正は ja のデータだけ。データの写し (`plans` ほか) は先頭に `_source` / `_source_hash` を持つ。訳のあるページの台帳は `_data/i18n_pages.yml` (hreflang を出すページ)。
- **ja のソースの日本語の直書きは残す**: 既存の node テストが include のソースの日本語・href・Liquid の式を照合しているため、共通部品は行内の `{% if page.lang == 'ja' %}原文{% else %}{{ 訳 }}{% endif %}` か `{{ tx.x | default: 元の式 }}` で英中の値だけを引く。header / footer は英中用の写し `_includes/header-intl.html` / `_includes/footer-intl.html` を include する。アイランドと JS は `<html lang>` を読む (`src/lib/site-lang.js`) か、同じファイルの中の 3 言語の表 (`const TEXT = { ja, en, 'zh-tw' }`、ja は今の文字列のまま)。
- **英中の見た目の直し**は `:root:not(:lang(ja))` の下だけ (ja の CSS を変えない)。
- **言語の切り替え** (`_includes/lang-switch.html`) は 3 か所。ヘッダー (variant `header`) は言語のボタン (lucide の `Languages` 24px + 今の言語名 + `ChevronDown`。言語名は xl 以上だけ見せ、1024〜1279px はアイコン + ▾ だけ。押せる範囲は 40px 以上、開いている間は `aria-expanded:` の variant で背景を変える。読み上げの名前は「表示言語: 日本語」の形) + 閉じた一覧 (`<ul hidden>` の中の `a[hreflang]` 3 本) の開閉型 (disclosure。`role="menu"`・`aria-haspopup` は使わない) で、island `LangMenu` が開閉し、キーの判定は `src/lib/lang-menu.js`。幅 lg (1024px) 以上だけに出す (768〜1023px は ja の行に収まらない)。ja の 1024px は行の余りが数 px しかないので (切り替えの負の左右余白 `lg:-ml-7 lg:-mr-4` で場所を作っている)、ヘッダーのナビ・ボタンの文を長くしない (`e2e/i18n-nav.spec.ts`・`header-enterprise.spec.ts` が止める)。フッターとドロワーは SEO と JS が無いときの道として `a[hreflang]` の文字リンクのまま。一番外の `data-i18n-switch` と一覧の `a[hreflang]` / `lang` / `aria-current` を外さない (`checks/nav.mjs`・ja-identity・`/join/` のコードの引き継ぎ (`src/main.js`) が使う)。アイコンは他と同じ lucide の写し (`_includes/icon.html`) で、自前の SVG は描かない。
  - ヘッダーの右の並びは 言語のボタン → 法人様はこちら (`btn-secondary`) → Microsoft Store のバッジ (一番右。高さ 38px で普通のボタンとそろえる。Store の掲載ページへ向く)。ボタンどうしを詰める負の左余白 (`md:-ml-1 lg:-ml-4`) は後ろのバッジに付ける (`header-enterprise.spec.ts`・`i18n-nav.spec.ts` が並びを止める)。ドロワーの `data-links` はダウンロードが先頭・法人様はこちらが末尾。
  - `<button>` の指の形のカーソルは `src/app.css` の base 層の規則 (`button:not(:disabled), [role="button"]:not(:disabled)`) で一括に付ける (Tailwind v4 の preflight は付けない)。button ごとに `cursor-pointer` を足さない。
- **検査の道具** (`scripts/i18n/`、`_config.yml` の exclude で公開しない。依存なし):

  ```bash
  # ja のページ (en/・zh-tw/ 以外の全 .html) が基点の _site とバイト一致 (許した差分 = ?v=<数字>・hreflang の link・og:locale:alternate・data-i18n-switch の要素だけ除く)。0 = 一致 / 1 = 差分 / 2 = 使い方
  node scripts/i18n/ja-identity.mjs <基点の _site> _site
  # ビルド出力の検査 (scripts/i18n/checks/*.mjs を名前の順に実行。CI の Verify build output からも呼ぶ)。0 = OK / 1 = エラー / 2 = ディレクトリが無い
  node scripts/i18n/check-site.mjs _site
  # ja のソースを直したら英中も直してから、英中のページ / l10n の hash を書き直す
  node scripts/i18n/accept-site.mjs en/price/index.html zh-tw/price/index.html _data/l10n/en/plans.yml
  # 基点の _site を作る (ja を変える前のコミットで 1 回)
  bash scripts/i18n/build-site-base.sh <commit> <出力の _site>
  ```

  - `source-hash.mjs`: ja のソースの正規化 (CRLF・コメント・行末の空白・空行を除く) の sha256。`src/lib/i18n-site-tools.test.js` が英中の全ページと l10n の hash の一致を検査する (`npm test`)。
  - `parity.mjs`: ja と英中のソースの構造 (`id`・`data-dl`・`data-island`・`data-*` の名前・`<img src>`・include の並び) の一致。各ページの node テストが使う。`<img src>` と include の名前は言語のフォルダ (`/en/`・`/zh-tw/`) を除いて比べる。
  - **docs の訳の include** (`_includes/docs/<en|zh-tw>/<日本語と同じ名前>.html`): 先頭の Liquid コメントに元のファイルと節 (一番外の `<section id>`、最初の節の前は `_head`) ごとの hash を持ち、`npm test` (`checkTranslatedSources`) が元のファイルの実在・節の id の並び・節ごとの hash を照合する。コメントは道具が書くので手で直さない。
    日本語の節を直したら、`node scripts/i18n/docs-diff.mjs [en|zh-tw]` で直しが要る節と日本語の今のソースを見て英中の同じ節を直し、`node scripts/i18n/accept-site.mjs _includes/docs/en/03-detect.html --section detect` (`--section` を省くと全部の節) で hash を書き直す。
    構造は `compareStructure(日本語の include, 訳の include)`、ビルド出力は `node scripts/check-docs.mjs` (英中の docs のページも生成されていれば見て、`/en/docs/#x` は英語のページの id で判定する) で確かめる。
    英中の docs の骨組み (`en/docs/index.html`・`en/docs/web/index.html`・`zh-tw/…`) は公開していて、台帳に載る (`src/lib/i18n-site-docs-skeleton.test.js`)。目次の訳は `_data/l10n/<lang>/docs_toc.yml` (id と並びは日本語と同じ)。
    **日本語の docs を直したら、英中の訳も同じ変更で直す** (節ごとの hash が合わないと `npm test` が落ちる)。手順: `node scripts/i18n/docs-diff.mjs` で直しが要る節を見る → 英中の同じ節を直す (画面の語はアプリの画面の文のとおり) → `node scripts/i18n/accept-site.mjs <訳の include> --section <節>` → `npm test`・ビルド・`node scripts/check-docs.mjs`・`node scripts/i18n/check-site.mjs _site`。sitemap の lastmod は日本語の docs と英中の docs で別々 (`_config.yml` の `last_modified_at_extra_paths`。日本語の docs は言語のフォルダを除く)。
    訳の中の画面の語は、アプリの画面の文をそのまま使う。英中の docs のページの出力は `checks/pages-docs.mjs` が日本語のページと構造 (id・目次・ページ内リンク・data-dl・画像・kv-row・`<details>`) を比べ、Web 版のリンクの言語・法務のリンクの `ja-link.html`・訳のあるページへのリンクの接頭辞を見る。
  - `checks/ja-lang.mjs`: `<html lang>` と `og:locale` (ja `ja`/`ja_JP`、en `en`/`en_US`、zh-tw `zh-Hant-TW`/`zh_TW`)。`/docs/api/reference/` だけは `en` (仕様書は英語だけ)。`checks/lang-text.mjs`: 英中のページの見える文に仮名・簡体字・禁止語が無いこと (本体は `scripts/i18n/site-lint.mjs`、用語集の写しを読む)。英語のデスクトップ API の案内の `<code>` の中だけは、API の値 `cancelled` を通す (つづりは API の仕様のまま。例外を広げない)。`checks/store.mjs`: Store のボタンの出し分け (下の項)。
  - `checks/seo.mjs`: 内部リンクはディレクトリのページなら末尾スラッシュ (`/price/`・`/docs/#plan`)、`/company/*` だけはスラッシュ無し (permalink がスラッシュ無し)。`.html` の URL へリンクしない。`?checkout=` のリンクは `rel="nofollow"`。Organization の `sameAs` の正は `_data/site.yml` の `seo.same_as` で、`twitter:site` のアカウントを含む。
  - sitemap の `<lastmod>` は `_plugins/last_modified_at.rb` (ページのソースの最後のコミットの日時。部品・データに本文を持つページは `_config.yml` の `last_modified_at_extra_paths` に足す。浅いクローンでは出さないので CI の Checkout は `fetch-depth: 0`)。
    - 履歴の最初のコミット (親の無いコミット) しか当たらないページは、控え `_data/lastmod.yml` (ソースのパス → 日時) の日時を使う。控えは `bundle exec ruby scripts/write-lastmod.rb` が今の値で書き直す。回すのは控えを作り直すときだけ (書き直したらコミットする)。普段は回さなくてよく、手で直さない。テストは `src/lib/sitemap-lastmod.test.js` (一時の git リポで jekyll build する。Bundler が無ければ skip)。
  - 検査を足すときは `scripts/i18n/checks/<名前>.mjs` (`export default function check(ctx)` がエラーの文字列の配列を返す) を足すだけ。node テストは `src/lib/i18n-site-<名前>.test.js` (`_site` を読まない)。
- **用語集の写し**: `scripts/i18n/glossary.json`・`glossary-chars.json` はアプリのリポの用語集 (正本) の写しで、**サイトで直接直さない**。語を足す・直すときは正本を直してから、`glossary-chars.json` はそのまま、`glossary.json` は各語の `note` を外して写し、`scripts/i18n/glossary.source.json` の `desktop_ref` (写した枝の名前)・`sha256` (改行を LF にそろえた内容の値、2 つ)・`note` を直す。`npm test` の `src/lib/i18n-site-lang.test.js` が sha256 を照合する。
- **ダウンロードの導線は Microsoft Store だけ (公式のバッジ)**: 公式サイトからインストーラを配る導線 (URL・切り替え・部品) は持たない。インストーラ版を今使っている人への移行の案内 (提供終了の期限・引き継がれるもの・アンインストールの注意) は文だけで、ダウンロードのリンクを付けない。
  - ダウンロードの役目の所は公式のバッジの画像 (`assets/img/store-badge/<ja|en|zh-tw>.svg`。出所・sha256・使い方は README の「Microsoft Store のバッジ」)。置き場所 (ヒーロー・CTA・docs の #install・/join/) は `store-button.html`、ヘッダーと料金のカード (Free の帯) もバッジ (`store-badge-img.html`)、フッターとドロワーは文字のリンク (文はバッジに書かれた文。ドロワーは文字しか出せず、フッターは文字のリンクの列のため)。料金のカードのダウンロードのカード (HOBBY) は青い主ボタン「アプリをダウンロード」(`_data/plans.yml` の `cta.label`、行き先は同じ。`plan.subscribe` は /subscribe/ だけが読む)。バッジはサイトの地が暗いので配布元の dark 版。画像は変形しない (`width="161" height="44"` を保ち、CSS では高さだけ。普通のボタンの所は 38px、トップの冒頭とページ末尾の案内は 60px / sm 以上 72px (`store-button.html` の `size="hero"`))。`<img>` の class の `store-badge` は外さない (本文 `.rich-prose` の img の枠・角丸・余白をバッジに当てない目印。描いた寸法は `e2e/store-badge.spec.ts` が見る)。バッジを包む `<a>` (`store-button.html`・ヘッダー) には `store-badge-link` を付ける (dark 版の地と縁は暗い地に溶けるので、画像の外側に明るい 1px の縁を box-shadow で描く。寸法は変えない)。外部のバッジのスクリプトは読み込まない (SRI を付けられず、shadow DOM で `data-dl` の計測から漏れる)。
  - Store へ向くリンクの行き先は Microsoft Store のインストーラを直接ダウンロードする URL `https://get.microsoft.com/installer/download/<ID>?referrer=appbadge&source=www.deepmosaic.co.jp` (3 言語で同じ。押すと小さなインストーラがダウンロードされ、開くと Microsoft Store を通して入る。応答は常にファイルの保存なので `target` を付けない。URL は `_includes/store-install-url.html` だけが組み、部品に ID を直書きしない。流入元は載せない)。JSON-LD の `downloadUrl` と `llms(-full).txt` は検索とクローラ向けにクエリの無い掲載ページ。
  - `_data/site.yml` の `distribution.store_enabled` は true のまま置く (false はダウンロードの導線が無くなるので検査がエラーにする)。読むのは部品 (`store-button.html` と Store 版だけの説明の部品) だけ。ほかのページに条件を書かない (一覧は `scripts/i18n/checks/store.mjs` の先頭)。動作環境の表には Store 版の行を置かない (入手先は Store だけ。検査が行の無いことを見る)。
  - 検査: `node scripts/i18n/check-site.mjs _site` (`checks/store.mjs`。バッジの画像・alt・寸法・行き先・target が無いこと・料金のカードのボタンの文・計測の目印と、出力のどこにもインストーラの受け口・配布物 (`download/latest`・`latest.json`・`setup.exe` など) が無いこと、Store のインストーラの URL (`STORE_INSTALLER_MARK`) は目印の付いた <a> とドロワーの先頭だけにあることを見る)。

### デスクトップ API の仕様書と案内の写し

`/docs/api/reference/` は、アプリのリポの生成の道具が作った英語の仕様書の写し (layout を通らず、自分の CSP の meta を持つ)。

- 写しは `docs/api/reference/index.html`、記録 (入力と出力の sha256) は `scripts/desktop-api/reference.source.json`。**どちらも手で直さない。** 文を直すときはアプリのリポの仕様を直してから作り直す。
- 作る: `node scripts/desktop-api/sync-reference.mjs --from <アプリのリポ> [--work-dir <フォルダ>]`。アプリのリポは切り離された HEAD にする (枝の名前を記録に残さない)。
- 古さの検査: 同じ命令に `--check`。公開の前に回し、落ちたら作り直す。
- 案内 (`/docs/api/`・`/en/docs/api/`・`/zh-tw/docs/api/`) の本文は `_includes/desktop-api/guide/<言語>.md` (アプリのリポの原稿の写し)。**手で直さない。** 原稿を直してから、同じ道具で写しと記録を作り直す。日本語の `docs/api/index.html` (冒頭と末尾の文) を直したら、英中の 2 枚も同じ変更で直し、`node scripts/i18n/accept-site.mjs en/docs/api/index.html zh-tw/docs/api/index.html` を回す。
- 案内を描くのは `_includes/desktop-api/guide.html` (文字を持たない。節の id は外から指されるので変えない)。版と URL は `_data/desktop_api.yml` だけに書く。
- HTML コメントと inline の script の検査 (`checks/public.mjs`・`public-repo.test.js`・`i18n-site-csp.test.js`) は、記録とパス・sha256 が一致する写し 1 本だけを外す。例外を広げない。`_data/csp.yml` に写しのハッシュを足さない。
- `.gitattributes` の `-text` を外さない (改行が変わると sha256 が合わなくなる)。`src/app.css` の `@source not` も外さない (写しの語が class として拾われる)。
- ビルドの出力は `checks/desktop-api.mjs` が、仕様書の写しが在ることと sha256、案内のページが写しの節・見出し・コード・表をそのまま描いていることを見る。

## Conventions

- 用語: 検出対象 (label 0) の日本語の表示名は「局部」。英中の訳は `body areas` (`private` を付けない) / `身體部位`。識別子 (`porn` / `detect_genitalia` / label の数値 / env 名 / API の欄名) は変えない
- Jekyll の Liquid テンプレート構文
- 画像は `assets/img/` に配置。**WebP 必須** (例外: Microsoft Store のバッジは配布元の SVG のまま)
  - スクリーンショットはアプリのリポの撮影の道具が **PNG で**出力する。
    `assets/img/screenshots/` にコピーしたら **必ず** `node scripts/optimize-images.mjs --apply`
    を通すこと。忘れると参照だけ `.webp` のまま残り、画像が表示されなくなる
  - 変換は ffmpeg (libwebp) で quality 82。ビルドには組み込まない
    (CI に ImageMagick/libvips を要求したくない。Vite に通すと URL が全部変わる)
  - `optimize-images.mjs` の既定の対象は **`assets/img/screenshots/` 直下だけ** (どこから実行しても同じ)。
    別の場所は `node scripts/optimize-images.mjs <dir> [--apply]` (cwd 基準、直下の PNG のみで再帰しない)。
    まず `--apply` なしで一覧を見る: `[DRY]` = 変換して元 PNG を削除 / `[KEEP]` = 参照あり / `[SKIP]` = 互換性優先
  - サイトの原稿 (HTML / `_includes` / JSON-LD / Markdown / YAML / CSS / アイランド) から `.png` のまま参照されている
    PNG は `--apply` でも**変換も削除もしない** (例: `logo-font.png` は `_includes/schema/organization.html` の JSON-LD、
    favicon 群は `_layouts/default.html`)。変換したいときは先に参照を `.webp` に書き換えてから実行する。
    判定は `src/lib/image-optimize.js` (`npm test`)。Liquid / HTML のコメント内と `scripts/` / `e2e/` /
    README・CLAUDE / `*.test.js` の記述は参照に数えない。Liquid で組み立てたパスは検出できない
  - `<img>` には **`width` / `height` を必ず付ける** (CLS 対策)。ヒーローだけ
    `fetchpriority="high"` で lazy にしない (LCP 要素のため)、それ以外は
    `loading="lazy" decoding="async"`
- 動画は `assets/videos/` に配置。トップの hero は `assets/videos/hero-shape.webm` (Pexels 素材 ID 8379044 を
  Deepmosaic で検出・精緻化して書き出した 1080p から 6 秒 / 1280px / VP9 / ≤ 3 MB を切り出し、poster は
  `assets/img/hero/hero-shape-poster.webp`、`<video>` の中の `<img>` は video 非対応のフォールバック)。
  四角い枠と形に沿ったモザイクの比較静止画は `assets/img/samples/shape-compare-N-{rect,shape}.webp` (同じフレームを設定だけ変えて
  書き出したもの。**未加工のフレームは公開しない**、figcaption に「素材: Pexels」)。差し替えの手順は
  デスクトップで複製 → 写しを「形を変更 → すべて → 四角」→ 両方を 1080p で書き出し → ffmpeg で切り出し →
  `node scripts/optimize-images.mjs <dir> --apply`。`src/lib/top-page-features.test.js` が属性・実在・容量を固定する
- **docs (`/docs/`, `/docs/web/`) の構成**
  - `docs/index.html` / `docs/web/index.html` は front matter + 目次 + `{% include docs/*.html %}` の骨組みだけ。
    本文は章ごとに `_includes/docs/NN-*.html` (Desktop 6 章) と `_includes/docs/web.html`
  - 目次は `_data/docs_toc.yml` が単一情報源 (`_includes/docs-toc-list.html` が描画)。節を足したら
    本文の `<section id>` と目次の両方に書く。**既存 20 個の節 ID (about … trouble) はアプリ内ヘルプ /
    `/price/` / `/spec/` / `llms.txt` が参照する契約** — 改名・削除しない (`src/lib/docs-check.js` の
    `LEGACY_DOCS_IDS` が CI で強制する)
  - 節見出しは `{% include docs-h2.html kicker="章名" title="節名" %}`、定義表は `.kv / .kv-row / .kv-key /
    .kv-val / .kv-alt` をマークアップで直接使う (生ヘックス禁止)、キーは `<kbd>`
  - 検査: `node scripts/check-docs.mjs` (ビルド後)。スクショを差し替えたら
    `node scripts/check-docs.mjs --fix-dims` で `<img>` の width/height を実寸に同期する (`_includes/docs/` の下の言語のフォルダも)
  - スクリーンショットはアプリのリポの撮影の道具 (既定素材は 4K の非露骨サンプル) → `screenshots/*.png` を `assets/img/screenshots/` へコピー →
    `node scripts/optimize-images.mjs --apply` → `--fix-dims`。撮れない画面 (初回セットアップ中 /
    アップデート通知 / オフラインバナー / 他端末のサインイン) は文章のみ
  - 英中の docs と英中のトップは、その言語の画面の画像を `assets/img/screenshots/en/`・`assets/img/screenshots/zh-tw/` に同じ名前で置いて使う
    (撮影の道具の `--langs ja,en,zh-TW` の出力 `<out>/<lang>/*.png`。フォルダごとに `node scripts/optimize-images.mjs <dir> --apply`)。
    言語別の画像の alt・figcaption には `(Japanese UI)` / `（日文介面）` を付けない。言語別の画像が無い所は日本語の画像を使い、印を付ける
  - 未実装・無効の機能は書かない (`Pro（無制限）` は `public: false` のプラン。モザイクの精緻化 (**公開面 = 本文 / alt / figcaption / llms.txt / アセット名にモデルの名前を書かない。呼び方は「モザイクの精緻化」「物体の形に沿ったモザイク」。`top-page-features.test.js` が固定**) は 2.5.0 から GPU 機で既定 ON なので 03-detect / 04-edit に載せる (2.6.0 からは設定なしの標準機能)、Web 版は 2.6.1 から WebGPU の shader-f16 に対応した環境でだけ有効 = `web.html` にはその条件と「対応しない環境では四角い枠」を書く)。
    「使用時間の計測」の文は勝手に変えない
- **スタイルは Tailwind CSS v4**。デザイントークン/移植した独自スタイルは `src/app.css` の `@theme` / `@layer components`、それ以外は markup に Tailwind ユーティリティを直書き。Materialize.css は使わない。
- **対話部品は Svelte 5 アイランド** (`src/islands/*.svelte`)。`src/main.js` が `[data-island="…"]` 要素にマウントする（プログレッシブ・エンハンスメント: JS 無効でも動作）。jQuery / lity は使わない。back-to-top と scroll-reveal は `main.js` の素の JS。
- **DL 計測の目印は `data-dl` 属性**。`src/main.js` の `initDownloadTracking()` が
  `a[data-dl]` **だけ**を見て GA4 の `file_download` を送る (href は書き換えない)。
  Web 版への導線 (DL ではない) は `data-dl` の id の末尾を `-webapp` にすると `web_app_open` で送られる
  (`attribution.js` の `ga4EventNameFor`)。Web 版の導線を足すときはこの命名に揃える。
  **DL ボタンを増やしたら `data-dl` を必ず付ける**（付け忘れると計測から静かに漏れる。CI が
  ページ単位で存在をチェックする）。値は GA4 の `link_id` になるので置き場所ごとに変える。
  純ロジックは `src/lib/attribution.js`（DOM に触らない。`node --test` で検証）。
  **素の href にクエリを焼き込まないこと** — 全訪問者とクローラに同じ utm が配られる。
- **流入元 (utm_*・参照元) を保存しない・リンクの URL に付けない** (クッキーポリシーに「保存していません」と書いているため)。
  以前に保存した `dm_attr`・`dm_attr_first` は `init()` の先頭の `clearStoredAttribution` が全部のページで消す。この処理も、クッキーポリシーに書いてあるので外さない (`e2e/no-attribution.spec.ts`)。
- 新クラス追加時は Tailwind の `@source`（`src/app.css`）が対象 HTML を走査していること。新ディレクトリの HTML は `@source` に追加。
- **CSP (meta)**: 方針の正は `_data/csp.yml` (冒頭の注記に従う)。inline の `<script>` は 1 行・Liquid なしで hash を足す。版を固定した外部の資源には SRI。
- Front matter: 全ページに `layout` / `title` / `description` を必ず指定 (SEO)
  - `title` はパンくず JSON-LD とナビが使う。SERP 用の文字列は `seo_title` に書く
    (無ければ `title｜<共通サフィックス>` が自動で組まれる)。**全角 30 文字以内**に収めること
- **製品説明の文言は `_data/entity.yml` が単一真実源**。トップの
  「Deepmosaic とは」/ JSON-LD の `disambiguatingDescription` / `llms.txt` /
  `/mosaic-removal/` / `/price/` `/spec/` のリード文が全てここを参照する。
  ページ側に直書きすると訂正として機能しなくなる
- **語彙ポリシー**: 「モザイクを *除去* するアプリ」という誤認が続いているため、
  製品説明では**方向を含む動詞**を使う。「モザイク処理」「モザイク作業」は日本語として
  かける／外すの両方向を指すので、単独では使わない (「モザイクをかける」「焼き込む」)。
  「除去」という語を置いてよいのは以下だけ:
  - トップの `meta description` (ランキング要因ではなくスニペット専用)
  - `_data/faq.yml` の質問文 1 件 (ユーザーが検索窓に打つ語との一致)
  - `/mosaic-removal/` (封じ込めシンク)
  - JSON-LD の `disambiguatingDescription` / `llms.txt`

  `<title>` / `h1` / kicker / 本文には置かない。打ち消しコピー自体が「モザイク 除去」
  クエリとの関連度を上げ、**より多くの誤認流入を呼び込む逆効果**を持つため。
- ⚠️ `<meta name="robots">` に **`noarchive` / `nocache` を追加しない**。Bing は
  これを Copilot での生成 AI 利用の可否として扱うため、入れると Copilot から消える

## Dependencies

**Ruby (`Gemfile`)**
- `jekyll` (~> 4.4)
- 関連プラグイン (`jekyll-feed`, `jekyll-seo-tag`, `jekyll-sitemap`)
- ローカルのプラグイン `_plugins/last_modified_at.rb` (sitemap の lastmod。gem を足さない)

**Node (`package.json`, devDependencies)**
- `tailwindcss` + `@tailwindcss/vite` (v4, CSS-first)
- `svelte` (v5, `mount()` API) + `@sveltejs/vite-plugin-svelte`
- `vite`

**外部 (CDN, 条件付き)**
- `video.js` (docs のみ・`needs_video: true` 時。SRI 付き。版を上げたら `integrity` を npm の同じ版の `dist/` から求め直す)

---

## Harness Binding (Agent Orchestration Contract)

ユーザー global `CLAUDE.md` のハーネス設計を本リポジトリで起動するためのバインディング。

### ドメインエージェント (`.claude/agents/`)

| Agent | 担当境界 |
|---|---|
| `jekyll-engineer` | `_config.yml` `_layouts/` `_includes/` `_data/` `Gemfile` (Jekyll 構造) |
| `content-engineer` | `index.html` `404.html` `docs/` `company/` `price/` (ページコンテンツ) |
| `frontend-engineer` | `assets/css/` `assets/js/` `assets/fonts/` `assets/img/` `assets/videos/` `assets/others/` |
| `seo-engineer` | `CNAME` `BingSiteAuth.xml` `sitemap.xml` `robots.txt` (SEO / 配信設定) |

並列起動: 4 エージェントは互いに素。`_config.yml` / `_layouts/default.html` の変更は全ページに影響するので architect 経由で共有してから着手。

### ゲート検証コマンド (Gate Verification Commands)

#### Jekyll ビルド (構文チェック)
```bash
npm run build && bundle exec jekyll build --strict_front_matter
```

> ⚠️ **`--strict_variables` は使えない**。Jekyll 4.4 の CLI に
> そのフラグは存在せず、付けると `invalid option` で落ちる。`_config.yml` の
> `liquid.strict_variables` として有効化することはできるが、`page.noindex` /
> `page.schemas` / `page.seo_title` など**未定義キーの分岐を全て例外にする**ため、
> このサイトの設計とは両立しない。ゲートは `--strict_front_matter` のみ。

front matter が YAML として読めるか (引用符なしの値の中の `: `・値の先頭の YAML の記号・引用符の閉じ忘れ・タブのインデントなど) は `npm test` の `src/lib/front-matter.test.js` が全ページを先に見る (YAML の依存を足さない小さな検査で、見る形・見ない形は `src/lib/front-matter.js` の先頭のコメント。テストの front matter の読み取り `fmScalar` もここにある)。

#### ビルド出力の回帰チェック
CI (`.github/workflows/jekyll.yml` の `Verify build output`) が実施する。ローカルで
同じことを確認したいときは、素通しファイルが HTML 化していないかと、出力に HTML コメントが無いかを見る。

```bash
head -1 _site/llms.txt _site/robots.txt _site/llms-full.txt   # <!doctype が出たら NG
node scripts/i18n/check-site.mjs _site   # checks/public.mjs が出力の HTML コメントを止める (ほかの検査も一緒に回る)
```

#### リンクチェック (オプション)
```bash
bundle exec jekyll build && find _site -name "*.html" | head -3
```

#### ブラウザ E2E（問い合わせフォームほか）

```bash
npm run e2e:install            # 初回のみ (Chromium)
npm run e2e                    # build → jekyll build → _site/ を 4173 で配信 → Playwright
E2E_SKIP_BUILD=1 npm run e2e   # ビルド済みの _site/ を使う (CI と同じ経路)
```

`e2e/inquiry.spec.ts` は `/enterprise/inquiry/` の送信フロー（検証エラーの aria 属性 /
全角電話の正規化 / 200・429・502 の文面 / 完了カードのフォーカス / `website` 欄 / payload の形）を
固定する。`e2e/contact.spec.ts` (メール + お問い合わせ内容の 2 項目) は
`/contact/` の kind=general 側（項目立ての切り替え / 本文の上限 / `kind: 'general'` を載せた
payload に氏名・件名・バージョンが載らないこと）を固定する。
共通の道具立ては `e2e/lib/inquiry-harness.ts`。
**送信先は spec が `page.route` で差し替え、それ以外の外部通信は abort する** ため
本物の Worker は叩かない。endpoint と kind はビルド出力の `data-endpoint` / `data-kind` から
読むので、`_data/inquiry.yml` や `_includes/inquiry-form.html` の受け渡しが切れたら落ちる。

`e2e/mobile-nav.spec.ts` はモバイルドロワーを Pixel 7 エミュレーションで **tap** し、
同一オリジンのリンクに `download` 属性が無いこと / 保存が起きず遷移することを固定する
（CI の grep ガードは `download={!!…}` の形しか拾えず、`Boolean(x)` は素通りする）。
この spec だけは本番へ向けられる — 公開後の確認に使う:

```bash
E2E_BASE_URL=https://www.deepmosaic.co.jp npx playwright test   # 配信サーバを立てず、mobile-nav だけを実行
```

`E2E_BASE_URL` を渡すと `playwright.config.ts` が対象を読み取りだけの spec に絞る
（問い合わせフォームの spec を本番へ向けない）。解析系のリクエストは spec が abort する。

英中のページ (i18n): `E2E_SKIP_BUILD=1 npx playwright test e2e/i18n-layout.spec.ts` が台帳 `_data/i18n_pages.yml` の英中のページを 2 つの幅 (1280×800 と Pixel 7) で開き、横スクロール・はみ出し・日本語の残りが無いことを見る。`DM_I18N_SHOTS=1` を足すと全ページの全面のスクリーンショットも撮る。許可の一覧は `e2e/i18n-allow.json` (`{ version, entries[] }`、足してよいのは検査の誤検出だけで各項目に理由が必須)。
ほかに `e2e/i18n-contact.spec.ts` (英中のお問い合わせ・導入相談・参加・404)・`e2e/i18n-nav.spec.ts` (言語の切り替え。ヘッダーの一覧のキーボード・開閉・幅 768/1024/1280 のはみ出し、ブラウザの言語が英中でも ja のページに案内の帯を出さないこと) がある。どれも `npx playwright test` の全件に入る。

⚠️ **E2E 一式 (`e2e/` `playwright.config.ts`) は `_config.yml` の `exclude` に入れる。**
外すと Jekyll が `_site/` に複製して配信してしまう（CI の `Verify build output` が検知する）。

#### dev server スモーク
```bash
bundle exec jekyll serve --port 4000 &
sleep 3 && curl -s http://localhost:4000/ | grep -q "<html"
```

### プロジェクト固有チェックリスト

#### code-reviewer 観点
- [ ] 全ページに front matter (`layout` / `title` / `description`) があるか
- [ ] `<title>` が全角 30 文字以内か (超えるなら `seo_title` を書く)
- [ ] Liquid 構文エラーがないか (`{{ }}` / `{% %}`)
- [ ] 英中の文は `_data/lang/{en,zh-tw}.json` / `_data/l10n/<lang>/` から引き、ja の直書きは変えていないか (ja-identity が通る)
- [ ] 製品説明の文言を `_data/entity.yml` 経由で参照しているか (直書き禁止)
- [ ] 「モザイク処理」を方向を明示せずに単独で使っていないか (語彙ポリシー)
- [ ] レスポンシブ (モバイル) でレイアウトが崩れていないか
- [ ] 画像に `alt` 属性と `width` / `height` があるか。**alt が実画像の内容と一致するか**
      (「設定パネルが開いている」と書きながら開いていない alt にしない)

#### security-reviewer 観点
- [ ] 外部 JS / iframe を読み込む場合 SRI / CSP を考慮しているか
- [ ] `target="_blank"` リンクに `rel="noopener noreferrer"` があるか
- [ ] 機密情報 (API キー / メールアドレス生情報) が公開ページに混ざっていないか
- [ ] `_config.yml` の `url` / `baseurl` がリーク前提の正しい値か

### 層間通信ルール

許可された呼び出し経路:

```
[_config.yml] サイト全体設定
        ↓
[_layouts/default.html] 共通テンプレート
        ↓ {% include %}
[_includes/*.html] ヘッダ / フッタ / 部品
        ↓
[index.html / 404.html / docs/* / company/* / price/*] 各ページ
        ↓
[assets/css/*] [assets/js/*] [assets/img/*]
```

直接通信禁止:

- 各ページから `_layouts/` / `_includes/` をスキップして独自 HTML を書かない (テンプレート遵守)
- インライン CSS / JS は最小限。基本は `assets/` 配下のファイルから読む
- ページ間で重複する HTML 断片は `_includes/` に抽出

### 複雑度別スキップルール

| 複雑度 | 例 | 実行範囲 |
|---|---|---|
| 小規模 | テキスト修正、画像差し替え、リンク修正 | content-engineer 単独 → code-reviewer |
| 中規模 | 新ページ追加、layout 拡張、新言語追加 | 全 5 フェーズ |
| 大規模 | サイト構造刷新、デザインシステム刷新、Jekyll → 他 SSG 移行 | 全 5 フェーズ + architect 必須 |
