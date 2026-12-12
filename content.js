// Kütüphanem - YouTube sayfasında çalışan kısım
// 1) İzlediğin videoları ve aramalarını uygulama için kaydeder
// 2) İzlenmiş / istemediğin videoları YouTube'da gizler
// 3) Uygulamanın YouTube oturumunla veri okuyabilmesi için aracılık eder

const DEFAULTS = {
  enabled: true,
  hideWatched: true,
  watchedThreshold: 50,
  hideShorts: false,
  channels: [],
  keywords: []
};
let settings = { ...DEFAULTS };

// Karşılaştırma için metni sadeleştirir: büyük/küçük harf, I/ı/İ/i ve ş/ğ/ü gibi işaretler fark etmez
const norm = (s) => (s || "").replace(/[İIı]/g, "i").toLowerCase()
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const local = {
  get: (k, d) => new Promise((r) => chrome.storage.local.get({ [k]: d }, (o) => r(o[k]))),
  set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r))
};

/* ---------- Uygulama için aracı (aynı kökenden, oturumla veri okur) ---------- */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "ytt-fetch") return;
  if (!/^https:\/\/www\.youtube\.com\//.test(msg.url)) { sendResponse({ ok: false }); return; }
  fetch(msg.url, { credentials: "include" })
    .then((r) => r.text())
    .then((text) => sendResponse({ ok: true, text }))
    .catch(() => sendResponse({ ok: false }));
  return true;
});

/* ---------- İzlenenleri ve aramaları kaydet ---------- */
let lastKey = null;
async function record() {
  const key = location.pathname + location.search;
  if (key === lastKey) return;
  lastKey = key;
  const p = new URLSearchParams(location.search);

  if (location.pathname === "/watch" && p.get("v")) {
    const seen = await local.get("seen", []);
    const id = p.get("v");
    if (!seen.includes(id)) { seen.push(id); await local.set("seen", seen.slice(-5000)); }
  }
  if (location.pathname === "/results" && p.get("search_query")) {
    const q = p.get("search_query").trim();
    if (!q) return;
    let list = await local.get("searches", []);
    list = list.filter((s) => norm(s.q) !== norm(q));
    list.push({ q, t: Date.now() });
    await local.set("searches", list.slice(-60));
  }
}

/* ---------- Temizleyici ---------- */
const ITEM_SELECTOR = [
  "ytd-rich-item-renderer", "ytd-video-renderer", "ytd-compact-video-renderer",
  "ytd-grid-video-renderer", "yt-lockup-view-model"
].join(",");
const SHORTS_SELECTOR = [
  "ytd-reel-shelf-renderer", "ytd-rich-shelf-renderer[is-shorts]",
  "ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])",
  "ytm-shorts-lockup-view-model", "ytd-reel-item-renderer"
].join(",");
const outerOf = (el) => el.closest("ytd-rich-item-renderer") || el;

function watchedPercent(item) {
  let max = 0;
  item.querySelectorAll('[style*="width"]').forEach((el) => {
    let node = el, ok = false;
    for (let i = 0; i < 4 && node && node !== item; i++) {
      const tag = (node.id + " " + (node.className || "") + " " + node.tagName).toLowerCase();
      if (tag.includes("progress") || tag.includes("resume-playback")) { ok = true; break; }
      node = node.parentElement;
    }
    if (!ok) return;
    const m = (el.getAttribute("style") || "").match(/width:\s*([\d.]+)%/);
    if (m) max = Math.max(max, parseFloat(m[1]));
  });
  return max;
}

function channelBlocked(names) {
  return settings.channels.some((c) => {
    const cn = norm(c);
    if (!cn) return false;
    for (const n of names) if (n && (n === cn || n === "@" + cn.replace(/^@/, "") || n.includes(cn))) return true;
    return false;
  });
}

function shouldHide(item) {
  if (settings.hideWatched && watchedPercent(item) >= settings.watchedThreshold) return true;
  if (settings.channels.length) {
    const names = new Set();
    item.querySelectorAll('a[href^="/@"], a[href*="/channel/"], ytd-channel-name').forEach((el) => {
      names.add(norm(el.textContent));
      const h = (el.getAttribute && el.getAttribute("href") || "").match(/\/(@[^/?]+)/);
      if (h) names.add(norm(decodeURIComponent(h[1])));
    });
    if (channelBlocked(names)) return true;
  }
  if (settings.keywords.length) {
    const t = item.querySelector("#video-title, h3, a[title]");
    const title = norm(t ? (t.getAttribute("title") || t.textContent) : "");
    if (title && settings.keywords.some((k) => norm(k) && title.includes(norm(k)))) return true;
  }
  return false;
}

function hide(el) { el.style.display = "none"; el.dataset.ytTemizGizli = "1"; }

function clean() {
  if (!settings.enabled) return;
  document.querySelectorAll(ITEM_SELECTOR).forEach((item) => {
    const outer = outerOf(item);
    if (!outer.dataset.ytTemizGizli && shouldHide(item)) hide(outer);
  });
  if (settings.hideShorts) {
    try { document.querySelectorAll(SHORTS_SELECTOR).forEach((el) => hide(outerOf(el))); } catch (e) {}
  }
}

function resetAll() {
  document.querySelectorAll("[data-yt-temiz-gizli]").forEach((el) => {
    el.style.display = "";
    delete el.dataset.ytTemizGizli;
  });
}

function tick() { record(); clean(); }

let timer = null;
const schedule = () => { if (!timer) timer = setTimeout(() => { timer = null; tick(); }, 300); };

function load() {
  // Ayarlar yalnızca bu bilgisayarda (storage.local); uygulama hiç açılmadıysa eski yerden okunur
  chrome.storage.local.get({ settings: null }, (o) => {
    const apply = (s) => { settings = { ...DEFAULTS, ...s }; resetAll(); tick(); };
    if (o.settings) apply(o.settings);
    else chrome.storage.sync.get(DEFAULTS, apply);
  });
}

chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.settings) load(); });
document.addEventListener("yt-navigate-finish", schedule);
new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
setInterval(tick, 2000);
load();
