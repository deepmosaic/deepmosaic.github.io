import './app.css';

// ---------------------------------------------------------------------------
// Vanilla progressive enhancements (no framework). These replace the old
// jQuery-wrapped assets/js/index.js. Svelte island mounts are added below.
// ---------------------------------------------------------------------------

// Scroll-triggered reveal: add `.animated` once each element enters the viewport.
function initScrollReveal() {
  if (!('IntersectionObserver' in window)) return;
  const els = document.querySelectorAll('.animate-on-scroll');
  if (!els.length) return;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('animated');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  els.forEach((el) => observer.observe(el));
}

// Back-to-top button: show past 500px, smooth-scroll to top on click.
function initBackToTop() {
  const btn = document.getElementById('backToTop');
  if (!btn) return;
  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 500);
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// `a[data-dl]` のクリックを GA4 に送る。リンクの href は書き換えない。
// 流入元は保存せず、以前のサイトが保存した記録は init() の先頭で消す (`src/lib/attribution.js`)。
import {
  clearStoredAttribution,
  ga4EventNameFor,
  ga4FileDownloadParams,
} from './lib/attribution.js';

function initDownloadTracking() {
  // capture 相で拾うのは、ナビゲーションが始まる前に送るため。
  // 中クリックは `click` ではなく `auxclick` が飛ぶので両方を見る。
  let lastSent = null;
  const onActivate = (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[data-dl]') : null;
    if (a === null) return;

    // `click` と `auxclick` が同一操作で続けて飛ぶ環境があるので重複を潰す。
    // **時刻をバケットに丸めない** — 境界をまたぐと同じ操作が 2 回送られる。
    // 「同じボタンを 500ms 以内に再度」だけを潰す (別のボタンなら必ず送る)。
    const now = Date.now();
    if (lastSent !== null && lastSent.dl === a.dataset.dl && now - lastSent.at < 500) return;
    lastSent = { dl: a.dataset.dl, at: now };

    // Web 版への導線 (`*-webapp`) は file_download に混ぜず web_app_open で送る
    window.gtag?.(
      'event',
      ga4EventNameFor(a.dataset.dl),
      ga4FileDownloadParams({
        href: a.href,
        // 画像だけのリンク (Microsoft Store のバッジ) は文が無いので画像の alt を使う
        text: a.textContent.trim() || (a.querySelector('img')?.alt ?? ''),
        id: a.dataset.dl ?? '',
        classes: a.className,
      })
    );
  };
  document.addEventListener('click', onActivate, true);
  document.addEventListener('auxclick', onActivate, true);
}

// ---------------------------------------------------------------------------
// `/join/`: 法人の案内メールのリンクの着地点。
//
// フラグメント (`#code=XXXX-XXXX-XXXX` / `#admin`) を読み、該当する案内だけを見せる。フラグメントは
// サーバーへ送られないので、組織コードは配信元のログに残らない。解釈は `src/lib/join-hash.js` の純関数。
//
// - **自動では開かない。** ページを開いただけでアプリを起動しない (利用者が「アプリで開く」を押す)。
// - DOM へは `textContent` と `setAttribute('href', …)` だけ。検証に通らない値は画面にも出さない。
// ---------------------------------------------------------------------------
import { joinAppUrl, parseJoinHash } from './lib/join-hash.js';
// ページの言語は <html lang> から読む。
import { pageLang, pick } from './lib/site-lang.js';
// 言語を切り替えても組織コード (フラグメント) を引き継ぐ
import { carryJoinHash } from './lib/join-switch.js';

/** 言語の切り替え (ヘッダー・フッター・ドロワー) のリンク */
const LANG_LINKS = '[data-i18n-switch] a[hreflang]';

const COPY_DONE = 'コピーしました。';
const COPY_FAILED = 'コピーできませんでした。組織コードを選択してコピーしてください。';
// コピーの結果の文の 3 言語の表 (ja は上の定数のまま)
const COPY_TEXT = {
  ja: { done: COPY_DONE, failed: COPY_FAILED },
  en: { done: 'Copied.', failed: "Couldn't copy. Select the organization code and copy it." },
  'zh-tw': { done: '已複製。', failed: '無法複製。請選取組織代碼後再複製。' },
};

function renderJoin(root) {
  const result = parseJoinHash(location.hash);
  root.querySelectorAll('[data-join-view]').forEach((el) => {
    el.hidden = el.dataset.joinView !== result.kind;
  });
  const open = root.querySelector('[data-join-open-code]');
  const codeEls = root.querySelectorAll('[data-join-code]');
  const copyStatus = root.querySelector('[data-join-copy-status]');
  if (copyStatus) copyStatus.textContent = '';
  if (result.kind === 'code') {
    codeEls.forEach((el) => {
      el.textContent = result.code;
    });
    open?.setAttribute('href', joinAppUrl(result.code));
  } else {
    // 前の表示 (hashchange 前) の値を残さない
    codeEls.forEach((el) => {
      el.textContent = '';
    });
    open?.removeAttribute('href');
  }
  return result;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error('clipboard unavailable');
}

/** 言語のリンクの行き先に、今のフラグメント (検証済みの値を作り直したもの) を付け直す。setAttribute だけ */
function carryHashTo(a) {
  const href = a.getAttribute('href');
  const next = carryJoinHash(href, location.hash);
  if (next !== href) a.setAttribute('href', next);
}

function syncJoinSwitchLinks() {
  document.querySelectorAll(LANG_LINKS).forEach(carryHashTo);
}

function initJoinPage() {
  const root = document.querySelector('[data-join]');
  if (!root) return;
  let current = renderJoin(root);
  syncJoinSwitchLinks();
  window.addEventListener('hashchange', () => {
    current = renderJoin(root);
    syncJoinSwitchLinks();
  });
  // ドロワー (MobileNav) は後から描かれるので、押した瞬間 (遷移の前) にも付け直す。中クリックは auxclick
  const onLangLink = (e) => {
    const a = e.target instanceof Element ? e.target.closest(LANG_LINKS) : null;
    if (a !== null) carryHashTo(a);
  };
  document.addEventListener('click', onLangLink, true);
  document.addEventListener('auxclick', onLangLink, true);
  const copy = root.querySelector('[data-join-copy]');
  const status = root.querySelector('[data-join-copy-status]');
  const copyMessages = pick(COPY_TEXT, pageLang());
  copy?.addEventListener('click', async () => {
    if (current.kind !== 'code') return;
    try {
      await copyText(current.code);
      if (status) status.textContent = copyMessages.done;
    } catch {
      if (status) status.textContent = copyMessages.failed;
    }
  });
}

// ---------------------------------------------------------------------------
// 英中の 404 への振り分け。
//
// GitHub Pages の 404 は 1 本 (ルートの 404.html) しか置けない。ルートの 404 には `[data-lang-404]` の印があり、
// その印があってパスが /en/・/zh-tw/ の下のときだけ、英中の 404 へ `location.replace` で移す (履歴に残さない)。
// 判定は `src/lib/lang-404.js` の純関数。印の無いページ・ja のパスでは何もしない。
// ---------------------------------------------------------------------------
import { lang404Target } from './lib/lang-404.js';

/** 英中の 404 へ移したら true (この後の初期化はしない) */
function redirectLang404() {
  if (!document.querySelector('[data-lang-404]')) return false;
  const target = lang404Target(location.pathname);
  if (target === null) return false;
  location.replace(target);
  return true;
}

// ---------------------------------------------------------------------------
// Svelte island mounts — each hydrates server-rendered (Jekyll) markup, so the
// page works without JS and islands only add interactivity.
// ---------------------------------------------------------------------------
import { mount } from 'svelte';
import MobileNav from './islands/MobileNav.svelte';
import Accordion from './islands/Accordion.svelte';
import Scrollspy from './islands/Scrollspy.svelte';
import VideoLightbox from './islands/VideoLightbox.svelte';
import RoiCalculator from './islands/RoiCalculator.svelte';
import Tabs from './islands/Tabs.svelte';
import InquiryForm from './islands/InquiryForm.svelte';
import LangMenu from './islands/LangMenu.svelte';

function mountIslands(selector, Component) {
  document.querySelectorAll(selector).forEach((el) => {
    // Pass the host element (behavior islands enhance existing DOM) plus any
    // data-* attributes (rendering islands read their config from these).
    mount(Component, { target: el, props: { host: el, ...el.dataset } });
  });
}

function init() {
  // 計測なしのページ・404 を含む全部のページで、最初に消す
  clearStoredAttribution(() => localStorage);
  if (redirectLang404()) return;
  initScrollReveal();
  initBackToTop();
  initJoinPage();
  // 計測なしのページ (`<html data-no-tracking>`、レイアウトの `page.no_tracking`) ではクリックを送らない。
  if (!document.documentElement.hasAttribute('data-no-tracking')) initDownloadTracking();
  mountIslands('[data-island="mobile-nav"]', MobileNav);
  mountIslands('[data-island="accordion"]', Accordion);
  mountIslands('[data-island="scrollspy"]', Scrollspy);
  mountIslands('[data-island="video-lightbox"]', VideoLightbox);
  mountIslands('[data-island="roi"]', RoiCalculator);
  mountIslands('[data-island="tabs"]', Tabs);
  mountIslands('[data-island="inquiry-form"]', InquiryForm);
  mountIslands('[data-island="lang-menu"]', LangMenu);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
