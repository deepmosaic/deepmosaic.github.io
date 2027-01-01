// 流入元の記録の後始末と、`a[data-dl]` の GA4 の計測。
//
// 流入元 (utm_* と外部の参照元) は保存しない。リンクの URL にも付けない。
// 以前のサイトが localStorage に保存した 2 件は、ページを開いた時に消す。
// DOM に触らない (配線は `src/main.js`)。`node --test` でそのまま検証できる。

/** 以前のサイトが流入元を保存していた localStorage のキー (直近・最初)。消すためだけに持つ */
export const LEGACY_ATTRIBUTION_KEYS = ['dm_attr', 'dm_attr_first'];

/**
 * 保存済みの流入元の記録 2 件だけを消す。ほかのキーには触らない。
 *
 * storage は関数で受ける。ブラウザの設定によっては `localStorage` を読むだけで throw するため。
 * 消せなくてもページの動作は続ける。
 *
 * @param {() => Pick<Storage, 'removeItem'>} getStorage
 */
export function clearStoredAttribution(getStorage) {
  for (const key of LEGACY_ATTRIBUTION_KEYS) {
    try {
      getStorage().removeItem(key);
    } catch {
      /* localStorage が使えない環境 */
    }
  }
}

/** Web 版への導線 (`data-dl="hero-webapp"` / `"cta-webapp"`) の id の末尾。 */
const WEB_APP_DL_SUFFIX = '-webapp';

/**
 * `a[data-dl]` のクリックを GA4 に送るときのイベント名。
 *
 * Web 版への導線はファイル DL ではなくページ遷移なので、`file_download` に混ぜると
 * Desktop 版の DL 数が水増しされる。id が `-webapp` で終わるものだけ `web_app_open` に分ける。
 * パラメータは `ga4FileDownloadParams` を共用する (link_id で導線を区別できる)。
 * 文字列でない値・欠けた値は従来どおり `file_download`。
 *
 * @param {unknown} id `data-dl` の値
 * @returns {'web_app_open' | 'file_download'}
 */
export function ga4EventNameFor(id) {
  return typeof id === 'string' && id.endsWith(WEB_APP_DL_SUFFIX) ? 'web_app_open' : 'file_download';
}

/**
 * GA4 の `file_download` (と `web_app_open`) に渡すパラメータ。
 *
 * **名前は Google の公式パラメータに揃える。** 揃えておけば標準ディメンションに乗り、
 * カスタムディメンションの登録 (上限 50・反映まで 24〜48h・遡及なし) が要らない。
 *
 * `file_name` がパス形式なのは、拡張計測が送る値の定義に合わせるため。
 * `link_id` は 8 箇所ある DL ボタンを区別する唯一の手段になる。
 *
 * @param {{href: string, text: string, id: string, classes: string}} link
 */
export function ga4FileDownloadParams({ href, text, id, classes }) {
  let pathname = href;
  try {
    pathname = new URL(href).pathname;
  } catch {
    /* href がそのまま入る。イベントを落とすほどではない */
  }
  return {
    file_extension: 'exe',
    file_name: pathname,
    link_url: href,
    link_text: (text ?? '').trim().slice(0, 100),
    link_id: id ?? '',
    link_classes: classes ?? '',
  };
}
