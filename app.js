// Kütüphanem — raflı uygulama
const YT = "https://www.youtube.com";
const DEFAULTS = {
  enabled: true,
  hideWatched: true,
  watchedThreshold: 50,
  hideShorts: false,
  channels: [],
  keywords: [],
  excludeSubs: true,
  period: "month",
  theme: "pixel",
  adventure: 40
};
const PERIODS = { week: "EgIIAw%3D%3D", month: "EgIIBA%3D%3D", year: "EgIIBQ%3D%3D", any: "" };
const SHELF_MAX = 14, SHELF_MIN = 4, PER_CHANNEL = 2;

let S = { ...DEFAULTS };

/* ================= Yardımcılar ================= */
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Karşılaştırma için metni sadeleştirir: büyük/küçük harf, I/ı/İ/i ve ş/ğ/ü gibi işaretler fark etmez
const norm = (s) => (s || "").replace(/[İIı]/g, "i").toLowerCase()
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const txt = (t) => (t && (t.simpleText || t.content || (t.runs || []).map((r) => r.text).join(""))) || "";
const local = {
  get: (k, d) => new Promise((r) => chrome.storage.local.get({ [k]: d }, (o) => r(o[k]))),
  set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r)),
  del: (k) => new Promise((r) => chrome.storage.local.remove(k, r))
};
const sync = {
  get: () => new Promise((r) => chrome.storage.sync.get(DEFAULTS, (o) => r({ ...DEFAULTS, ...o }))),
  set: (o) => new Promise((r) => chrome.storage.sync.set(o, r))
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// Sırayı koruyarak JSON ağacını gezer. fn false dönerse o dalın içine inmez.
function walk(root, fn) {
  const stack = [root];
  while (stack.length) {
    const o = stack.pop();
    if (!o || typeof o !== "object") continue;
    if (fn(o) === false) continue;
    const vals = Object.values(o);
    for (let i = vals.length - 1; i >= 0; i--) if (vals[i] && typeof vals[i] === "object") stack.push(vals[i]);
  }
}

function initialData(html) {
  if (!html) return null;
  const m = html.match(/(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

/* ================= YouTube'dan veri okuma ================= */
// Önce doğrudan (tarayıcı oturumuyla) dener; olmazsa açık bir YouTube sekmesi üzerinden okur.
let mode = null, helperTab = null, createdTab = null, loggedIn = null;
const isLogged = (t) => /"LOGGED_IN"\s*:\s*true/.test(t || "");

async function directFetch(url) {
  const r = await fetch(url, { credentials: "include" });
  return r.text();
}

async function sendRelay(tabId, url) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: "ytt-fetch", url });
    return res && res.ok ? res.text : null;
  } catch (e) { return null; }
}

function waitTab(tabId) {
  return new Promise((resolve) => {
    let finished = false;
    const done = () => { if (finished) return; finished = true; chrome.tabs.onUpdated.removeListener(l); resolve(); };
    const l = (id, info) => { if (id === tabId && info.status === "complete") done(); };
    chrome.tabs.onUpdated.addListener(l);
    chrome.tabs.get(tabId, (t) => { if (t && t.status === "complete") done(); });
    setTimeout(done, 20000);
  });
}

async function relayFetch(url) {
  if (helperTab != null) {
    const t = await sendRelay(helperTab, url);
    if (t != null) return t;
  }
  const tabs = await chrome.tabs.query({ url: YT + "/*" });
  for (const tab of tabs) {
    const t = await sendRelay(tab.id, url);
    if (t != null) { helperTab = tab.id; return t; }
  }
  if (createdTab == null) {
    const tab = await chrome.tabs.create({ url: YT + "/", active: false });
    createdTab = tab.id;
    await waitTab(tab.id);
    await sleep(1200);
  }
  for (let i = 0; i < 3; i++) {
    const t = await sendRelay(createdTab, url);
    if (t != null) { helperTab = createdTab; return t; }
    await sleep(1000);
  }
  return null;
}

async function ytText(path) {
  // Arama ve video sayfaları asla oturumla istenmez (YouTube geçmişine yazılmasın)
  if (/^\/(results|watch)\b/.test(path)) return ytAnonText(path);
  const url = YT + path;
  if (mode === "direct") return directFetch(url);
  if (mode === "relay") {
    const t = await relayFetch(url);
    if (t != null) return t;
    mode = null;
  }
  let direct = null;
  try { direct = await directFetch(url); } catch (e) {}
  if (direct && isLogged(direct)) { mode = "direct"; loggedIn = true; return direct; }
  const relayed = await relayFetch(url);
  if (relayed != null) { mode = "relay"; loggedIn = isLogged(relayed); return relayed; }
  mode = "direct"; loggedIn = false;
  if (direct != null) return direct;
  throw new Error("YouTube'a ulaşılamadı");
}

const ytData = async (path) => initialData(await ytText(path));

// Çerezsiz (anonim) istekler: YouTube hesabına göre kişiselleştirme yapmasın diye oturum çerezleri gönderilmez.
// Dil/bölge, tarayıcının dilinden alınır ki sonuçlar yine Türkçe gelsin.
function anonPath(path) {
  const [lang, region] = (navigator.language || "tr-TR").split("-");
  const extra = `hl=${encodeURIComponent(lang || "tr")}&gl=${encodeURIComponent((region || "TR").toUpperCase())}`;
  return path + (path.includes("?") ? "&" : "?") + extra;
}
async function ytAnonText(path) {
  const r = await fetch(YT + anonPath(path), { credentials: "omit", cache: "no-store" });
  if (!r.ok) throw new Error("YouTube anonim isteği başarısız: " + r.status);
  return r.text();
}
// ÖNEMLİ: Arama (/results) ve video (/watch) sayfaları HER ZAMAN çerezsiz istenir.
// Oturumla istenirse YouTube bu aramaları kullanıcının arama geçmişine yazar ve
// YouTube'daki önerileri bozar. Anonim sayfa okunamazsa (ör. bazı ülkelerdeki çerez
// onay ekranı) oturumlu isteğe DÜŞÜLMEZ; o kaynak sessizce atlanır.
async function ytAnonData(path) {
  try { return initialData(await ytAnonText(path)); } catch (e) { return null; }
}

window.addEventListener("pagehide", () => { if (createdTab != null) chrome.tabs.remove(createdTab).catch(() => {}); });

/* ================= Ayrıştırma ================= */
function lockupInfo(l) {
  const md = (l.metadata && l.metadata.lockupMetadataViewModel) || {};
  const rows = (md.metadata && md.metadata.contentMetadataViewModel && md.metadata.contentMetadataViewModel.metadataRows) || [];
  const parts = rows.map((r) => (r.metadataParts || []).map((p) => p.text && p.text.content).filter(Boolean));
  let channelId = "", handle = "";
  walk(md, (o) => {
    if (o.browseEndpoint && !channelId) {
      channelId = o.browseEndpoint.browseId || "";
      handle = (o.browseEndpoint.canonicalBaseUrl || "").replace(/^\//, "");
    }
  });
  let length = "";
  walk(l.contentImage || {}, (o) => {
    if (o.thumbnailBadgeViewModel && !length) {
      const t = o.thumbnailBadgeViewModel.text || "";
      if (/^\d+(:\d+)+$/.test(t)) length = t;
    }
  });
  return {
    id: l.contentId,
    title: txt(md.title),
    channel: (parts[0] && parts[0][0]) || "",
    handle, channelId,
    meta: (parts[1] || []).join(" • "),
    length, isShort: false
  };
}

function parseVideos(data) {
  const out = [], ids = new Set();
  if (!data) return out;
  walk(data, (o) => {
    const v = o.videoRenderer || o.compactVideoRenderer || o.gridVideoRenderer;
    if (v) {
      if (v.videoId && !ids.has(v.videoId)) {
        const by = v.ownerText || v.longBylineText || v.shortBylineText;
        const run = (by && by.runs && by.runs[0]) || {};
        const be = (run.navigationEndpoint && run.navigationEndpoint.browseEndpoint) || {};
        out.push({
          id: v.videoId,
          title: txt(v.title),
          channel: txt(by),
          handle: (be.canonicalBaseUrl || "").replace(/^\//, ""),
          channelId: be.browseId || "",
          meta: [txt(v.shortViewCountText || v.viewCountText), txt(v.publishedTimeText)].filter(Boolean).join(" • "),
          length: txt(v.lengthText),
          isShort: !!(v.navigationEndpoint && v.navigationEndpoint.reelWatchEndpoint)
        });
        ids.add(v.videoId);
      }
      return false;
    }
    const l = o.lockupViewModel;
    if (l) {
      if (l.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && l.contentId && !ids.has(l.contentId)) {
        out.push(lockupInfo(l));
        ids.add(l.contentId);
      }
      return false;
    }
    if (o.reelItemRenderer || o.shortsLockupViewModel || o.reelShelfRenderer) return false;
  });
  return out;
}

/* ================= Senin verilerin ================= */
async function getHistory(force) {
  const c = await local.get("histCache", null);
  if (!force && c && Date.now() - c.ts < 20 * 60 * 1000) return c.items;
  const items = parseVideos(await ytData("/feed/history")).filter((v) => !v.isShort);
  await local.set("histCache", { ts: Date.now(), items });
  return items;
}

const fixUrl = (u) => (u && u.startsWith("//") ? "https:" + u : u || "");

async function getSubs(force) {
  const c = await local.get("subsCache2", null);
  if (!force && c && Date.now() - c.ts < 12 * 3600 * 1000) return c;
  const subs = { ts: Date.now(), ids: [], handles: [], titles: [], channels: [] };
  try {
    walk(await ytData("/feed/channels"), (o) => {
      if (o.channelRenderer) {
        const c = o.channelRenderer;
        if (c.channelId) subs.ids.push(c.channelId);
        const be = c.navigationEndpoint && c.navigationEndpoint.browseEndpoint;
        if (be && be.canonicalBaseUrl) subs.handles.push(norm(be.canonicalBaseUrl.replace(/^\//, "")));
        const t = norm(txt(c.title));
        if (t) subs.titles.push(t);
        const th = (c.thumbnail && c.thumbnail.thumbnails) || [];
        if (c.channelId && !subs.channels.some((x) => x.id === c.channelId)) {
          subs.channels.push({
            id: c.channelId,
            title: txt(c.title),
            handle: be && be.canonicalBaseUrl ? be.canonicalBaseUrl.replace(/^\//, "") : "",
            avatar: fixUrl(th.length ? th[th.length - 1].url : "")
          });
        }
        return false;
      }
    });
  } catch (e) {}
  await local.set("subsCache2", subs);
  return subs;
}

const STOP = new Set((("ve ile bir bu şu o için da de ki mi mı mu mü ne nasıl neden niye en çok daha gibi olan oldu olarak var yok ben sen biz siz onlar her ama ya veya hem kadar sonra önce şimdi artık bile sadece bütün tüm hiç hep diye yani nedir neler kim hangi bunu şunu onu benim senin bizim gün yıl kısım bölüm part video videolar izle izleyin canlı yayın resmi yeni ilk son tam türkçe altyazılı " +
  "the and for with you your how what this that from are was were will can not all out our who why when best new full official video videos part episode live stream vs feat ft shorts top review reaction")).split(" ").map((w) => norm(w)));

function topKeywords(history, n) {
  const count = new Map(), shown = new Map(), chNames = new Set(history.map((v) => norm(v.channel)));
  for (const v of history) {
    const seenHere = new Set();
    (v.title || "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).forEach((raw) => {
      const key = norm(raw);
      if (key.length < 4 || STOP.has(key) || /^\d+$/.test(key) || chNames.has(key) || seenHere.has(key)) return;
      seenHere.add(key);
      count.set(key, (count.get(key) || 0) + 1);
      if (!shown.has(key)) shown.set(key, raw.toLocaleLowerCase("tr"));
    });
  }
  return [...count.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => shown.get(k));
}

/* ================= Raf planı ================= */
let ctx = null, queue = [], shown = new Set(), loading = false, generation = 0, shelvesBuilt = 0;

function channelBlocked(v) {
  const names = [norm(v.channel), norm(v.handle)];
  return S.channels.some((c) => {
    const cn = norm(c);
    if (!cn) return false;
    return names.some((n) => n && (n === cn || n === "@" + cn.replace(/^@/, "") || n.includes(cn)));
  });
}
const keywordBlocked = (v) => { const t = norm(v.title); return S.keywords.some((k) => norm(k) && t.includes(norm(k))); };
const isSub = (v) => ctx.subIds.has(v.channelId) || (v.handle && ctx.subHandles.has(norm(v.handle))) || (v.channel && ctx.subTitles.has(norm(v.channel)));
const isKnownChannel = (v) => ctx.histChannels.has(norm(v.channel)) || isSub(v);

/* ================= Öğrenen öneri =================
   1) Gösterim hafızası: sana gösterilip açmadığın videolar geri plana düşer (üstel sönme, aşağıda).
   2) Kaynak çeşitliliği: her seferinde farklı arama/izleme/konu kaynakları seçilir, son kullanılanlar dinlenir.
   3) Arama çeşitliliği: aynı arama her seferinde farklı sıralamayla (yeni / tarih / alaka) sorulur.
   4) Keşif: bir rafın videolarından birinin "benzerleri" sonraya eklenir, öneriler aynı kümede dönüp durmaz.
   5) Olumsuz geri bildirim: "İlgilenmiyorum" dediğin kanal ve konular da geri plana düşer. */
const HOUR = 3600 * 1000;
const SEARCH_VARIANTS = () => [PERIODS[S.period] || "", "CAI%3D", ""]; // süre filtresi / en yeni / alaka
const MAX_EXPLORE = 40;
let learn = { imp: {}, src: {}, negCh: {}, negW: {} }, learnTimer = null, impThisRun = new Set(), explored = 0;

// Türkçe için hafif gövdeleme: 6+ harfli kelimelerde yaygın ekleri en fazla üç tur kırpar,
// kök en az 4 harf kalır. norm() ş/ı/ü gibi harfleri sadeleştirdiği için ekler sade biçimde yazılı.
// Örn. "gitarları" → "gitar", "kameralarda" → "kamer", "kamera" → "kamer"; tüm biçimler aynı köke düşer.
const TR_SUFFIXES = [
  "lerinden", "larindan", "lerinde", "larinda", "lerine", "larina", "lerini", "larini", "leriyle", "lariyla",
  "lerden", "lardan", "lerde", "larda", "lerle", "larla",
  "lerin", "larin", "leri", "lari", "ler", "lar",
  "sinden", "sindan", "sunden", "sundan", "sinde", "sinda", "sunde", "sunda",
  "inden", "indan", "unden", "undan", "inde", "inda", "unde", "unda",
  "siyla", "siyle", "suyla", "suyle", "iyla", "iyle", "uyla", "uyle", "yla", "yle",
  "ndan", "nden", "nda", "nde", "dan", "den", "tan", "ten", "da", "de", "ta", "te",
  "sini", "sunu", "nin", "nun", "sin", "sun", "in", "un",
  "si", "su", "yi", "yu", "ya", "ye", "ni", "nu", "i", "u", "a", "e"
];
function stemTr(w) {
  if (w.length < 6 || /\d/.test(w)) return w;
  let s = w;
  for (let pass = 0; pass < 3; pass++) {
    const suf = TR_SUFFIXES.find((x) => s.endsWith(x) && s.length - x.length >= 4);
    if (!suf) break;
    s = s.slice(0, -suf.length);
  }
  // ünsüz yumuşaması: kitab-ı → kitap, imparatorluğ-u → imparatorluk (ğ sadeleşince g olur)
  if (s !== w) s = s.replace(/g$/, "k").replace(/b$/, "p");
  return s;
}
// [kök, kelimenin kendisi] çiftleri — ekranda ve aramalarda okunur biçimi göstermek için
const stemPairs = (t) => {
  const seen = new Set(), out = [];
  norm(t).replace(/[^\p{L}\p{N}\s]/gu, " ").split(" ").forEach((w) => {
    if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w)) return;
    const st = stemTr(w);
    if (st.length < 4 || seen.has(st)) return;
    seen.add(st);
    out.push([st, w]);
  });
  return out;
};
const words4 = (t) => stemPairs(t).map(([st]) => st);

let learnLoaded = false;
async function loadLearning() {
  const l = await local.get("learn", null);
  learnLoaded = true;
  learn = { imp: {}, src: {}, negCh: {}, negW: {}, ...(l || {}) };
}
function saveLearning() {
  clearTimeout(learnTimer);
  learnTimer = setTimeout(() => {
    const prune = (obj, max) => {
      const keys = Object.keys(obj);
      if (keys.length <= max) return obj;
      keys.sort((a, b) => obj[b][1] - obj[a][1]);
      const out = {}; keys.slice(0, max).forEach((k) => (out[k] = obj[k])); return out;
    };
    learn.imp = prune(learn.imp, 6000);
    learn.src = prune(learn.src, 600);
    local.set("learn", learn);
  }, 400);
}

/* ================= Matematiksel öneri çekirdeği =================
   (A) Üstel sönme — gösterim yorgunluğu:  f(t) = f₀ · 2^(−Δt / yarı ömür)
       Her gösterimde f ← f(t) + 1. Yakın zamanda gösterilen güçlü ceza alır, ceza zamanla silinir.
   (B) Çevrimiçi lojistik regresyon — senin tıklamalarından öğrenen kişisel puan:
       P(aç) = σ(w·x),   w ← w + η·[(y − P)·x − ρ·(w − w₀)]
       w₀ bugünkü sabit puanlardır; yani ilk gün davranış aynıdır, sonra sana göre kayar.
   (C) MMR — rafı çeşitlendirme:  v* = argmax [ λ·uygunluk(v) − (1−λ)·K·max benzerlik(v, seçilenler) ]
   Hepsi bu bilgisayarda hesaplanır; ağırlıklar yalnızca tarayıcıda saklanır. */
const FATIGUE_HALF = 3 * 24 * HOUR;          // yorgunluk yarı ömrü: 3 gün
const FATIGUE_SKIP = 3.5;                    // bu kadar "taze yorgunlukta" video hiç gösterilmez
const FEATS = ["bias", "newCh", "esc", "short", "long", "views", "fatigue", "negCh", "negTopic"];
const W0 = { bias: 0, newCh: 1, esc: 0, short: 0, long: 0, views: 0, fatigue: -4, negCh: -2.5, negTopic: -1.5 };
const LR = 0.08, NEG_WEIGHT = 0.15, REG = 0.01, W_CLIP = 8;
const MMR_K = 3;
let impX = new Map(), openedRun = new Set();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function fatigueNow(id) {
  const im = learn.imp[id];
  if (!im) return 0;
  return im[0] * Math.pow(0.5, Math.max(0, Date.now() - im[1]) / FATIGUE_HALF);
}

function recordImpression(id) {
  if (!id || impThisRun.has(id)) return false;
  impThisRun.add(id);
  // [sönen yorgunluk, son gösterim zamanı, toplam gösterim sayısı]
  const total = ((learn.imp[id] && learn.imp[id][2]) || (learn.imp[id] ? Math.round(learn.imp[id][0]) : 0)) + 1;
  learn.imp[id] = [fatigueNow(id) + 1, Date.now(), total];
  saveLearning();
  return true;
}

// süre ("12:34") ve izlenme ("1.234 görüntüleme", "5,3 B", "1,2 Mn", "12K views")
function lenSec(len) {
  if (!len || !/^\d+(:\d+)+$/.test(len)) return null;
  return len.split(":").reduce((s, x) => s * 60 + parseInt(x, 10), 0);
}
function viewsOf(meta) {
  const t = (meta || "").toLocaleLowerCase("tr");
  const en = /\bviews?\b/.test(t);
  const m = t.match(/([\d.,]+)\s*(b|bin|mn|milyon|mr|milyar|k|m)?\s*(görüntüleme|izlenme|views?)/);
  if (!m) return null;
  const n = parseFloat(en ? m[1].replace(/,/g, "") : m[1].replace(/\./g, "").replace(",", "."));
  if (!isFinite(n)) return null;
  const u = m[2] || "";
  return Math.round(n * ((en ? { k: 1e3, m: 1e6, b: 1e9 } : { b: 1e3, bin: 1e3, mn: 1e6, milyon: 1e6, mr: 1e9, milyar: 1e9 })[u] || 1));
}

function features(v, isEsc) {
  const sec = lenSec(v.length), views = viewsOf(v.meta);
  let neg = 0;
  for (const w of words4(v.title)) if ((learn.negW[w] || 0) >= 2) neg++;
  return {
    bias: 1,
    newCh: ctx && !isKnownChannel(v) ? 1 : 0,
    esc: isEsc ? 1 : 0,
    short: sec != null && sec < 300 ? 1 : 0,
    long: sec != null && sec > 2100 ? 1 : 0,
    views: views == null ? 0 : clamp((Math.log10(views + 1) - 4) / 2, -2, 2),
    fatigue: impThisRun.has(v.id) ? 0 : fatigueNow(v.id),
    negCh: learn.negCh[norm(v.channel)] || 0,
    negTopic: neg
  };
}
const weights = () => (learn.w = { ...W0, ...(learn.w || {}) });
// Sıralama puanı: sabit terim hariç (sabit terim herkes için aynı kaydırmadır)
function rankScore(x) {
  const w = weights();
  let z = 0;
  for (const f of FEATS) if (f !== "bias") z += w[f] * x[f];
  return z;
}
function learnFrom(x, y, weight) {
  const w = weights();
  let z = 0;
  for (const f of FEATS) z += w[f] * x[f];
  const p = 1 / (1 + Math.exp(-z));
  for (const f of FEATS) w[f] = clamp(w[f] + LR * (weight * (y - p) * x[f] - REG * (w[f] - W0[f])), -W_CLIP, W_CLIP);
  learn.wN = (learn.wN || 0) + 1;
}
function modelOnOpen(v) {
  if (!v || openedRun.has(v.id)) return;
  openedRun.add(v.id);
  learnFrom(impX.get(v.id) || features(v, !!v.esc), 1, 1);
  saveLearning();
}
// Bu dizmede gösterilip açılmayanlar → olumsuz örnek (daha düşük ağırlıkla; çoğu video zaten açılmaz)
function flushNegatives() {
  impThisRun.forEach((id) => {
    if (openedRun.has(id)) return;
    const x = impX.get(id);
    if (x) learnFrom(x, 0, NEG_WEIGHT);
  });
  impX = new Map(); openedRun = new Set();
}
window.addEventListener("pagehide", () => { if (!learnLoaded) return; flushNegatives(); local.set("learn", learn); });

const TOTAL_SKIP = 4;                        // açılmadan toplam bu kadar gösterilen video bir daha gelmez
function hardSkip(v) {
  if (!impThisRun.has(v.id)) {
    const im = learn.imp[v.id];
    if (fatigueNow(v.id) >= FATIGUE_SKIP) return true;                          // çok yakın zamanda defalarca gösterildi
    if (im && (im[2] || Math.round(im[0])) >= TOTAL_SKIP && !ctx.watched.has(v.id)) return true; // 4 kez gösterildi, hiç açılmadı
  }
  return (learn.negCh[norm(v.channel)] || 0) >= 3;                            // bu kanaldan 3 video reddedildi
}

const simCache = new Map();
function titleSet(v) {
  let s = simCache.get(v.id);
  if (!s) { s = new Set(words4(v.title)); simCache.set(v.id, s); }
  return s;
}
// başlık benzerliği: ikili kelime kümelerinde kosinüs = |A∩B| / √(|A|·|B|)
function titleSim(a, b) {
  const A = titleSet(a), B = titleSet(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => { if (B.has(w)) inter++; });
  return inter / Math.sqrt(A.size * B.size);
}

function pick(list, bonus, opts = {}) {
  const pool = [];
  list.forEach((v, i) => {
    if (!v.id || v.isShort || shown.has(v.id) || ctx.watched.has(v.id) || ctx.dismissed.has(v.id)) return;
    if (channelBlocked(v) || keywordBlocked(v) || hardSkip(v)) return;
    if (S.excludeSubs && isSub(v)) return;
    const x = features(v, !!opts.esc);
    pool.push({ v, x, rel: rankScore(x) - i * 0.05 + (bonus ? bonus(v) : 0) }); // YouTube'un sırası küçük bir etki
  });
  const fresh = pool.filter((p) => p.rel > -3);           // hiç ya da az gösterilmişler
  const cand = (fresh.length >= SHELF_MIN ? fresh : pool).slice();
  // MMR: maceracılık arttıkça çeşitlilik ağırlığı artar (λ: 0,75 → 0,5)
  const adv = clamp((S.adventure == null ? 40 : S.adventure) / 100, 0, 1);
  const lambda = 0.75 - 0.25 * adv;
  const perCh = new Map(), out = [];
  while (cand.length && out.length < SHELF_MAX) {
    let best = -1, bestS = -Infinity;
    for (let j = 0; j < cand.length; j++) {
      const ck = norm(cand[j].v.channel) || cand[j].v.channelId;
      if ((perCh.get(ck) || 0) >= PER_CHANNEL) continue;
      let ms = 0;
      for (const u of out) ms = Math.max(ms, titleSim(cand[j].v, u));
      const s = lambda * cand[j].rel - (1 - lambda) * MMR_K * ms;
      if (s > bestS) { bestS = s; best = j; }
    }
    if (best < 0) break;
    const c = cand.splice(best, 1)[0];
    const ck = norm(c.v.channel) || c.v.channelId;
    perCh.set(ck, (perCh.get(ck) || 0) + 1);
    out.push(c.v);
    impX.set(c.v.id, c.x);
  }
  return out;
}

const srcKey = (item) => item.type.charAt(0) + ":" + norm(item.term || item.id);
function srcPenalty(item) {
  const u = learn.src[srcKey(item)];
  if (!u) return 0;
  return u[0] * 0.6 + (Date.now() - u[1] < 6 * HOUR ? 3 : 0);
}
function markSource(item) {
  const k = srcKey(item), u = learn.src[k] || [0, 0];
  learn.src[k] = [u[0] + 1, Date.now()];
  saveLearning();
  return u[0]; // bu kaynağın daha önce kaç kez kullanıldığı
}

function buildQueue() {
  const r = rng((Date.now() % 1e9) + 7);
  const jitter = () => r() * 1.5;
  const terms = new Set();
  const searches = [];
  ctx.searches.slice().reverse().forEach((s, i) => {
    const k = norm(s.q);
    if (!k || terms.has(k)) return;
    terms.add(k);
    const it = { type: "search", term: s.q };
    it.score = 3 - i * 0.15 - srcPenalty(it) + jitter();
    searches.push(it);
  });
  const ids = new Set(), related = [];
  ctx.history.forEach((v, i) => {
    if (ids.has(v.id)) return;
    ids.add(v.id);
    const it = { type: "related", id: v.id, depth: 0 };
    it.score = 3 - i * 0.04 - srcPenalty(it) + jitter();
    related.push(it);
  });
  const topics = ctx.topics.filter((t) => !terms.has(norm(t))).map((t, i) => {
    const it = { type: "topic", term: t };
    it.score = 2 - i * 0.2 - srcPenalty(it) + jitter();
    return it;
  });
  [searches, related, topics].forEach((l) => l.sort((a, b) => b.score - a.score));

  // Sıra: arama → izlenen → izlenen → konu → ...
  const q = [];
  let si = 0, ri = 0, ti = 0;
  while (si < searches.length || ri < related.length || ti < topics.length) {
    if (si < searches.length) q.push(searches[si++]);
    for (let k = 0; k < 2 && ri < related.length; k++) q.push(related[ri++]);
    if (ti < topics.length) q.push(topics[ti++]);
  }
  return q;
}

async function candidates(item) {
  const used = markSource(item);
  if (item.type === "related") {
    return parseVideos(await ytAnonData(`/watch?v=${encodeURIComponent(item.id)}`)).filter((v) => v.id !== item.id);
  }
  const variants = SEARCH_VARIANTS();
  const sp = variants[used % variants.length];
  return parseVideos(await ytAnonData(`/results?search_query=${encodeURIComponent(item.term)}${sp ? "&sp=" + sp : ""}`));
}

// Bir raftan, tercihen yeni bir kanaldan bir video seçip onun benzerlerini sıraya ekler
function addExploration(item, list) {
  if (explored >= MAX_EXPLORE || (item.depth || 0) >= 2 || !list.length) return;
  const fresh = list.filter((v) => !isKnownChannel(v));
  const pool = fresh.length ? fresh : list;
  const seed = pool[Math.floor(Math.random() * pool.length)];
  if (queue.some((q) => q.type === "related" && q.id === seed.id)) return;
  explored++;
  const at = Math.min(queue.length, 2 + Math.floor(Math.random() * 5));
  queue.splice(at, 0, { type: "related", id: seed.id, depth: (item.depth || 0) + 1 });
}

/* ================= Kitaplık çizimi ================= */
const shelvesEl = $("shelves");
const peekEl = $("peek");
let allVideos = [], done = false, pureMisses = 0;

const PALETTES = {
  classic: [
    { c: "#8b2e2e", f: "#e8c98d" }, { c: "#712828", f: "#e8c98d" },
    { c: "#2f4b5f", f: "#dccb9e" }, { c: "#4a6677", f: "#efe3c2" },
    { c: "#bca880", f: "#4b3421" }, { c: "#a68f65", f: "#3c2a18" },
    { c: "#7b4a2b", f: "#e6c58c" }, { c: "#94592f", f: "#f1d49c" },
    { c: "#3a4651", f: "#d2be8e" }, { c: "#5b3b2b", f: "#e1c088" },
    { c: "#c9b994", f: "#5a3f27" }, { c: "#3d5a4f", f: "#e3d1a2" }
  ],
  pixel: [
    { c: "#D97757", f: "#141413" }, { c: "#D97757", f: "#141413" },
    { c: "#F0EEE6", f: "#3D3D3A" }, { c: "#E3DACC", f: "#5E5D59" },
    { c: "#D4A27F", f: "#2B211A" }, { c: "#3D3D3A", f: "#E3DACC" },
    { c: "#2A2926", f: "#D97757" }, { c: "#788C5D", f: "#F0EEE6" },
    { c: "#6A9BCC", f: "#141413" }, { c: "#B0AEA5", f: "#2A2926" },
    { c: "#A8553A", f: "#F0EEE6" }, { c: "#C4BFB0", f: "#3D3D3A" }
  ]
};
let PALETTE = PALETTES.pixel;

/* ---------- Piksel logo (blok harfler + kayık çift çizgi gölge) ---------- */
const GLYPHS = {
  Y: ["1...1", "1...1", ".111.", "..1..", "..1.."],
  O: [".111.", "1...1", "1...1", "1...1", ".111."],
  U: ["1...1", "1...1", "1...1", "1...1", ".111."],
  T: ["11111", "..1..", "..1..", "..1..", "..1.."],
  B: ["1111.", "1...1", "1111.", "1...1", "1111."],
  E: ["11111", "1....", "1111.", "1....", "11111"],
  X: ["1...1", ".1.1.", "..1..", ".1.1.", "1...1"],
  P: ["1111.", "1...1", "1111.", "1....", "1...."],
  L: ["1....", "1....", "1....", "1....", "11111"],
  R: ["1111.", "1...1", "1111.", "1..1.", "1...1"]
};

function pixelLogoSVG(text) {
  const U = 3, G = 2;               // mini kare boyu ve harf hücresi başına mini kare
  const cells = new Set();
  let x = 0;
  for (const ch of text) {
    if (ch === " ") { x += 3; continue; }
    const g = GLYPHS[ch];
    if (!g) continue;
    g.forEach((row, ry) => [...row].forEach((c, rx) => {
      if (c !== "1") return;
      for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) cells.add(((x + rx) * G + a) + "," + (ry * G + b));
    }));
    x += 6;
  }
  const has = (cx, cy) => cells.has(cx + "," + cy);
  const edges = (d) => {
    let p = "";
    cells.forEach((k) => {
      const [cx, cy] = k.split(",").map(Number);
      const X = cx * U + d, Y = cy * U + d;
      if (!has(cx, cy - 1)) p += `M${X} ${Y}h${U}`;
      if (!has(cx, cy + 1)) p += `M${X} ${Y + U}h${U}`;
      if (!has(cx - 1, cy)) p += `M${X} ${Y}v${U}`;
      if (!has(cx + 1, cy)) p += `M${X + U} ${Y}v${U}`;
    });
    return p;
  };
  let rects = "";
  cells.forEach((k) => {
    const [cx, cy] = k.split(",").map(Number);
    rects += `<rect x="${cx * U}" y="${cy * U}" width="${U}" height="${U}"/>`;
  });
  const w = ((x - 1) * G) * U + 10, h = 5 * G * U + 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${w} ${h}" height="100%" aria-hidden="true">
    <g fill="none" stroke="#D97757" stroke-width=".55" stroke-linecap="square">
      <path d="${edges(4.2)}"/><path d="${edges(2.6)}"/>
    </g>
    <g fill="#D97757" stroke="#B9603F" stroke-width=".35">${rects}</g>
  </svg>`;
}
$("pixelLogo").innerHTML = pixelLogoSVG("YOUEXPLORER");
/* ---------- Uygulama simgesi: piksel büyüteç + oynat ---------- */
const ICON = [
  "....######......", "..##########....", ".###......###...", ".##........##...",
  "##...p......##..", "##...pp.....##..", "##...ppp....##..", "##...pppp...##..",
  "##...ppp....##..", "##...pp.....##..", "##...p......##..", ".##........###..",
  ".###......#####.", "..##########.###", "....######...###", "..............##"
];
function pixelIconSVG() {
  const U = 3;
  const has = (x, y) => y >= 0 && y < 16 && x >= 0 && x < 16 && ICON[y][x] !== ".";
  const edges = (d) => {
    let p = "";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!has(x, y)) continue;
      const X = x * U + d, Y = y * U + d;
      if (!has(x, y - 1)) p += `M${X} ${Y}h${U}`;
      if (!has(x, y + 1)) p += `M${X} ${Y + U}h${U}`;
      if (!has(x - 1, y)) p += `M${X} ${Y}v${U}`;
      if (!has(x + 1, y)) p += `M${X + U} ${Y}v${U}`;
    }
    return p;
  };
  let o = "", w = "";
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = ICON[y][x];
    if (c === "#") o += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}"/>`;
    if (c === "p") w += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 55 55" height="100%" aria-hidden="true">
    <g fill="none" stroke="#D97757" stroke-width=".55"><path d="${edges(3.4)}"/><path d="${edges(2)}"/></g>
    <g fill="#D97757" stroke="#B9603F" stroke-width=".35">${o}</g>
    <g fill="#F0EEE6" stroke="#C4BFB0" stroke-width=".35">${w}</g>
  </svg>`;
}
$("appIcon").innerHTML = pixelIconSVG();


const VAR_THEMES = ["kasif", "sinema", "vhs", "acik", "pastel", "kontrast"]; // themes.css'teki temalar
function applyTheme() {
  const t = VAR_THEMES.includes(S.theme) || S.theme === "classic" ? S.theme : "pixel";
  const vt = VAR_THEMES.includes(t);
  document.body.classList.toggle("pixel", t === "pixel");
  document.body.classList.toggle("vt", vt);
  document.body.classList.toggle("yx-root", vt);
  if (vt) document.body.dataset.theme = t; else delete document.body.dataset.theme;
  PALETTE = PALETTES[t === "pixel" ? "pixel" : "classic"];
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let x = seed || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; };
}

// Raflara kapakları dizer: genişliğe göre her rafa kaç kapak sığacağı hesaplanır
const COVER_MIN = 236, COVER_GAP = 18;

function columns(container) {
  const avail = availWidth(container);
  const min = window.innerWidth <= 700 ? 150 : COVER_MIN;
  return Math.max(1, Math.floor((avail + COVER_GAP) / (min + COVER_GAP)));
}

function computeRows(videos, cols) {
  const rows = [];
  for (let i = 0; i < videos.length; i += cols) rows.push({ items: videos.slice(i, i + cols) });
  return rows;
}

function coverEl(v, ghost, cols, opts = {}) {
  const c = el("div", "cover" + (ghost ? " ghost" : ""));
  c.style.setProperty("--cols", cols);
  // her kapak rafa hafifçe farklı açıyla yaslanmış gibi dursun
  const tilt = ghost ? 0 : ((hash(v.id) % 5) - 2) * 0.35;
  c.style.setProperty("--tilt", tilt + "deg");

  const box = el("div", "cimg");
  if (!ghost) {
    const img = el("img");
    img.loading = "lazy"; img.alt = "";
    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/hqdefault.jpg`;
    box.appendChild(img);
    if (v.length) box.appendChild(el("span", "len", v.length));
    if (v.esc && !opts.group) {
      const b = el("span", "esc-badge" + (v.esc.pure ? " pure" : ""), v.esc.pure ? "keşif" : "kaçış");
      b.title = (v.esc.pure ? "Saf Keşif: " : "Kaçış: ") + v.esc.label;
      box.appendChild(b);
      c.classList.add("is-esc");
    }
    if (opts.group && opts.watched && opts.watched.has(v.id)) { c.classList.add("seen"); box.appendChild(el("span", "seen-badge", "izlendi")); }
  }
  if (!ghost && !opts.group) {
    const acts = el("div", "cacts");
    const no = el("button", null, "İlgilenmiyorum");
    no.title = "Bu videoyu bir daha gösterme";
    no.addEventListener("click", (e) => { e.stopPropagation(); dismissVideo(v); });
    const ban = el("button", null, "Kanalı gizle");
    ban.title = "Bu kanalı hiç gösterme";
    ban.addEventListener("click", (e) => { e.stopPropagation(); hideChannel(v); });
    acts.append(no, ban);
    box.appendChild(acts);
  }
  c.appendChild(box);

  const lab = el("div", "clabel");
  lab.appendChild(el("div", "ctitle", ghost ? "" : v.title));
  const meta = el("div", "cmeta", ghost ? "" : v.channel);
  if (!ghost && !opts.group && ctx && !isKnownChannel(v)) meta.appendChild(el("span", "new-ch", "yeni kanal"));
  lab.appendChild(meta);
  if (!ghost && v.esc && !opts.group) lab.appendChild(el("div", "cmeta2 cesc", "↗ " + v.esc.label));
  else if (!ghost && v.meta) lab.appendChild(el("div", "cmeta2", v.meta));
  c.appendChild(lab);

  if (ghost) return c;
  c.dataset.vid = v.id;
  c.tabIndex = 0;
  c.setAttribute("role", "link");
  c.setAttribute("aria-label", `${v.title} — ${v.channel}`);
  c.addEventListener("click", () => openVideo(v));
  c.addEventListener("keydown", (e) => { if (e.key === "Enter") openVideo(v); });
  return c;
}

function rowSig(row, cols, opts = {}) {
  return S.theme + "|" + cols + "|" + (opts.group ? "g" : "d") + "|" +
    row.items.map((v) => v.id + (v.esc ? "e" : "") + (opts.watched && opts.watched.has(v.id) ? "*" : "")).join(",");
}

function renderRow(row, cols, ghost, opts = {}) {
  const sec = el("div", "shelf");
  const books = el("div", "books covers");
  row.items.forEach((v) => books.appendChild(coverEl(v, ghost, cols, opts)));
  sec.append(books, el("div", "plank"));
  return sec;
}

const appear = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    appear.unobserve(e.target);
    if (e.target.closest("#shelves")) e.target.querySelectorAll(".cover[data-vid]").forEach((c) => {
      if (recordImpression(c.dataset.vid) && window.Escape) Escape.onImpression(allVideos.find((x) => x.id === c.dataset.vid));
    });
  });
}, { rootMargin: "0px 0px -6% 0px" });

function availWidth(container) {
  const padding = window.innerWidth <= 700 ? 12 : 28;
  // gizli bir bölmenin genişliği 0 görünür; o zaman sayfa genişliğinden hesapla
  const w = (container || shelvesEl).clientWidth ||
    Math.min(1560, document.documentElement.clientWidth) - (window.innerWidth <= 700 ? 24 : 56);
  return Math.max(200, w - padding);
}

// Verilen videoları verilen kaba raflar halinde dizer; değişmeyen raflara dokunmaz
function layoutInto(container, videos, opts = {}) {
  const cols = columns(container);
  const rows = computeRows(videos, cols);
  const kids = [...container.querySelectorAll(":scope > .shelf.real")];
  container.querySelectorAll(":scope > .shelf.ghostrow").forEach((n) => n.remove());
  rows.forEach((row, idx) => {
    const sig = rowSig(row, cols, opts);
    const old = kids[idx];
    if (old && old.dataset.sig === sig) return;
    const node = renderRow(row, cols, false, opts);
    node.classList.add("real");
    node.dataset.sig = sig;
    if (old) { node.classList.add("in"); old.replaceWith(node); kids[idx] = node; }
    else { container.appendChild(node); appear.observe(node); }
  });
  kids.slice(rows.length).forEach((n) => n.remove());
}

function layout() { layoutInto(shelvesEl, allVideos); }

function showGhosts(count, container) {
  const box = container || shelvesEl;
  const cols = columns(box);
  for (let r = 0; r < count; r++) {
    const fake = Array.from({ length: cols }, (_, k) => ({ id: "ghost" + r + "_" + k }));
    const node = renderRow({ items: fake }, cols, true);
    node.classList.add("ghostrow", "in");
    box.appendChild(node);
  }
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    hidePeek();
    if (!$("discoverView").hidden) layout();
    if (window.onGroupsResize) window.onGroupsResize();
  }, 150);
});

/* ================= Önizleme kartı ================= */
let peekTimer = null, hideTimer = null, activeSpine = null, peekVideo = null;

function schedulePeek(s, v) {
  clearTimeout(hideTimer);
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => showPeek(s, v), activeSpine ? 60 : 160);
}
function scheduleHide() {
  clearTimeout(peekTimer);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePeek, 220);
}
function hidePeek() {
  peekEl.classList.remove("show");
  peekEl.setAttribute("aria-hidden", "true");
  if (activeSpine) activeSpine.classList.remove("active");
  activeSpine = null; peekVideo = null;
}
peekEl.addEventListener("mouseenter", () => clearTimeout(hideTimer));
peekEl.addEventListener("mouseleave", scheduleHide);

function showPeek(s, v) {
  clearTimeout(hideTimer);
  if (activeSpine && activeSpine !== s) activeSpine.classList.remove("active");
  activeSpine = s; peekVideo = v;
  s.classList.add("active");

  const th = el("div", "pthumb");
  const img = el("img"); img.alt = "";
  img.src = `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`;
  th.appendChild(img);
  if (v.length) th.appendChild(el("span", "len", v.length));
  const body = el("div", "pbody");
  body.appendChild(el("div", "pt", v.title));
  const c = el("div", "pc", v.channel);
  if (!isKnownChannel(v)) c.appendChild(el("span", "new-ch", "yeni kanal"));
  body.appendChild(c);
  if (v.meta) body.appendChild(el("div", "pm", v.meta));
  const acts = el("div", "pacts");
  const play = el("button", "play", "▶ İzle");
  play.addEventListener("click", () => openVideo(v));
  const no = el("button", null, "İlgilenmiyorum");
  no.addEventListener("click", () => { hidePeek(); dismissVideo(v); });
  const ban = el("button", null, "Kanalı gizle");
  ban.addEventListener("click", () => { hidePeek(); hideChannel(v); });
  acts.append(play, no, ban);
  body.appendChild(acts);
  peekEl.replaceChildren(th, body);

  // Kartı kitabın üstüne yerleştir, ekrana sığdır
  const r = s.getBoundingClientRect();
  const pw = 300, ph = peekEl.offsetHeight || 330;
  let left = r.left + r.width / 2 - pw / 2 + window.scrollX;
  left = Math.max(window.scrollX + 10, Math.min(left, window.scrollX + window.innerWidth - pw - 10));
  let top = r.top + window.scrollY - ph - 16;
  const barH = document.querySelector(".topbar").offsetHeight;
  if (r.top - ph - 16 < barH + 6) top = r.bottom + window.scrollY + 10;
  peekEl.style.left = left + "px";
  peekEl.style.top = top + "px";
  peekEl.classList.add("show");
  peekEl.setAttribute("aria-hidden", "false");
}

function openVideo(v) {
  ctx.watched.add(v.id);
  if (!$("discoverView").hidden) modelOnOpen(v);
  if (window.Escape && !$("discoverView").hidden) Escape.onOpen(v);
  window.open(`${YT}/watch?v=${encodeURIComponent(v.id)}`, "_blank", "noopener");
}

/* ================= Videoları getirme ================= */
function setFooter(state) {
  const f = $("footer");
  f.replaceChildren();
  if (state === "loading") {
    f.append(el("span", "pix-prompt", "> "), document.createTextNode("Yeni kitaplar rafa diziliyor"), el("span", "cursor", "▌"));
  }
  if (state === "end" && allVideos.length) {
    f.append(el("div", null, "Kütüphanenin sonuna geldin."));
    const b = el("button", "btn", "↻ Yeniden diz");
    b.addEventListener("click", () => rebuild(true));
    f.appendChild(b);
  }
}

function interleave(lists) {
  const out = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) lists.forEach((l) => { if (l[i]) out.push(l[i]); });
  return out;
}

async function loadMore() {
  if (loading || !ctx || done) return;
  loading = true;
  const gen = generation;
  setFooter("loading");
  try {
    if (ctx.pure) {
      // Saf Keşif: raflar tamamen çerezsiz keşif motorundan (geçmiş/arama gerekmez)
      const batch = window.Escape ? await Escape.pureBatch(allVideos.length ? 16 : 10, gen) : [];
      if (gen !== generation) return;
      if (batch.length) { allVideos.push(...batch); layout(); pureMisses = 0; }
      else if (++pureMisses >= 3) done = true;
      return;
    }
    const lists = [];
    let got = 0;
    while (queue.length && (lists.length < 2 || got < 16)) {
      const item = queue.shift();
      let list = [];
      try { list = pick(await candidates(item)); } catch (e) { list = []; }
      if (gen !== generation) return;
      if (list.length < 3) continue;
      list.forEach((v) => shown.add(v.id));
      addExploration(item, list);
      lists.push(list);
      got += list.length;
      if (!allVideos.length && lists.length === 1) break; // ilk rafları hızlı göster
    }
    if (lists.length) {
      let merged = interleave(lists);
      if (window.Escape) merged = await Escape.mix(merged, gen);
      if (gen !== generation) return;
      allVideos.push(...merged);
      layout();
    }
    if (!queue.length) done = true;
  } finally {
    if (gen === generation) {
      loading = false;
      if (done) {
        layout();
        setFooter("end");
        if (!allVideos.length) {
          shelvesEl.querySelectorAll(".ghostrow").forEach((n) => n.remove());
          shelvesEl.appendChild(ctx.pure ? notice(
            "Keşif motoru şu an video bulamadı",
            "İnternet bağlantını kontrol edip tekrar dene.",
            "↻ Yeniden diz", () => rebuild(true)) : notice(
            "Şu an rafa dizecek yeni video bulamadım",
            "Birkaç video izleyip ya da arama yapıp tekrar dene. Ayarlardan “abone olduğum kanalları gösterme” seçeneğini kapatmak da daha çok sonuç getirir.",
            "↻ Yeniden diz", () => rebuild(true)));
        }
      } else {
        setFooter("");
        const s = $("sentinel").getBoundingClientRect();
        if (s.top < window.innerHeight + 900) loadMore();
      }
    }
  }
}

new IntersectionObserver((entries) => {
  if (entries[0].isIntersecting) loadMore();
}, { rootMargin: "900px 0px" }).observe($("sentinel"));

function notice(title, text, btnText, onClick) {
  const n = el("div", "notice");
  n.append(el("h3", null, title), el("p", null, text));
  if (btnText) {
    const b = el("button", "btn", btnText);
    b.addEventListener("click", onClick);
    n.appendChild(b);
  }
  return n;
}

async function rebuild(force) {
  generation++;
  ctx = null; // eski veriyle yükleme başlamasın
  loading = false; done = false;
  queue = []; shown = new Set(); allVideos = [];
  hidePeek();
  shelvesEl.replaceChildren();
  window.scrollTo({ top: 0 });
  const gen = generation;

  S = await sync.get();
  applyTheme();
  if (force) { await local.del("histCache"); await local.del("subsCache2"); }

  showGhosts(3);
  setFooter("loading");

  let history = [], subs = { ids: [], handles: [], titles: [] };
  try { history = await getHistory(force); } catch (e) {}
  if (gen !== generation) return;
  try { if (loggedIn !== false) subs = await getSubs(force); } catch (e) {}
  if (gen !== generation) return;

  const searches = await local.get("searches", []);
  const seen = await local.get("seen", []);
  const dismissed = await local.get("dismissed", []);

  flushNegatives();
  if (learnLoaded) {
    // Yalnızca öğrenilen ağırlıkları kaydet; depodaki diğer kayıtların (başka sekme vb.) üzerine yazma
    const stored = (await local.get("learn", null)) || {};
    stored.w = learn.w; stored.wN = learn.wN;
    await local.set("learn", stored);
  }
  await loadLearning();
  if (window.Escape) await Escape.load();
  setEscapeBtn();
  impThisRun = new Set(); explored = 0; pureMisses = 0;
  ctx = {
    history, searches,
    watched: new Set([...history.map((v) => v.id), ...seen]),
    dismissed: new Set(dismissed),
    subIds: new Set(subs.ids), subHandles: new Set(subs.handles), subTitles: new Set(subs.titles),
    histChannels: new Set(history.map((v) => norm(v.channel)).filter(Boolean)),
    topics: topKeywords(history, 14)
  };

  // Saf Keşif: geçmiş ve arama hiç yoksa ya da Maceracılık %100 ise raflar tamamen keşif motorundan dolar
  queue = buildQueue();
  ctx.pure = !window.Escape ? false : (!queue.length || S.adventure >= 100);
  if (window.Escape) Escape.reset({ pure: ctx.pure });
  if (ctx.pure) {
    queue = [];
    shelvesEl.querySelectorAll(".ghostrow").forEach((n) => n.remove());
    shelvesEl.prepend(pureBanner());
    showGhosts(2);
  } else if (!queue.length) {
    shelvesEl.replaceChildren(notice(
      "Rafları dizmek için biraz daha bilgiye ihtiyacım var",
      "YouTube'da birkaç video izle ya da arama yap. YouTube'da izleme geçmişin kapalıysa açman gerekir; aramalarını bundan sonra ben kaydedeceğim.",
      "YouTube'u aç", () => chrome.tabs.create({ url: YT })));
    setFooter("");
    return;
  }
  loadMore();
}

function pureBanner() {
  const b = el("div", "pure-banner");
  const why = S.adventure >= 100 && (ctx.history.length || ctx.searches.length)
    ? "Maceracılık %100 olduğu için raflar geçmişinden tamamen bağımsız dizildi."
    : loggedIn === false
      ? "YouTube'a giriş yapmadığın için geçmişini göremiyorum; raflar geçmişten bağımsız dizildi."
      : "Henüz izleme geçmişin ya da kayıtlı araman yok; raflar geçmişten bağımsız dizildi.";
  b.append(el("strong", null, "Saf Keşif"),
    el("span", null, ` · ${why} Her şey çerezsiz aramalarla bulunur ve kalite filtresinden geçer.`));
  if (loggedIn === false) {
    const a = el("button", "btn btn-dark", "YouTube'a giriş yap");
    a.addEventListener("click", () => chrome.tabs.create({ url: YT }));
    b.appendChild(a);
  }
  return b;
}

/* ================= Etkileşimler ================= */
let toastTimer = null;
function toast(msg, undo, extra) {
  const t = $("toast");
  t.replaceChildren(el("span", null, msg));
  if (extra) {
    const x = el("button", null, extra.label);
    x.addEventListener("click", () => { t.classList.remove("show"); extra.fn(); });
    t.appendChild(x);
  }
  if (undo) {
    const b = el("button", null, "Geri al");
    b.addEventListener("click", () => { undo(); t.classList.remove("show"); });
    t.appendChild(b);
  }
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 4500);
}

async function dismissVideo(v) {
  const idx = allVideos.findIndex((x) => x.id === v.id);
  if (idx < 0) return;
  allVideos.splice(idx, 1);
  ctx.dismissed.add(v.id);
  const list = await local.get("dismissed", []);
  list.push(v.id);
  await local.set("dismissed", list.slice(-5000));
  // kanalı ve başlıktaki kelimeleri olumsuz olarak öğren
  const ck = norm(v.channel), ws = words4(v.title);
  if (ck) learn.negCh[ck] = (learn.negCh[ck] || 0) + 1;
  ws.forEach((w) => (learn.negW[w] = (learn.negW[w] || 0) + 1));
  saveLearning();
  let removed = [];
  if (ck && learn.negCh[ck] >= 3) {
    removed = allVideos.filter((x) => norm(x.channel) === ck);
    allVideos = allVideos.filter((x) => norm(x.channel) !== ck);
  }
  layout();
  const msg = removed.length || (ck && learn.negCh[ck] >= 3)
    ? `Anladım, “${v.channel}” kanalından artık öneri getirmeyeceğim.`
    : "Bu video gösterilmeyecek; benzerlerini de daha az getireceğim.";
  toast(msg, async () => {
    ctx.dismissed.delete(v.id);
    await local.set("dismissed", (await local.get("dismissed", [])).filter((x) => x !== v.id));
    if (ck) learn.negCh[ck] = Math.max(0, (learn.negCh[ck] || 1) - 1);
    ws.forEach((w) => (learn.negW[w] = Math.max(0, (learn.negW[w] || 1) - 1)));
    saveLearning();
    allVideos.splice(idx, 0, v);
    removed.forEach((x) => { if (!allVideos.includes(x)) allVideos.push(x); });
    layout();
  }, ck && learn.negCh[ck] < 3 ? { label: "Kanalı da gizle", fn: () => hideChannel(v) } : null);
}

async function hideChannel(v) {
  const name = v.handle && v.handle.startsWith("@") ? v.handle : v.channel;
  if (!name) return;
  S.channels = [...new Set([...S.channels, name])];
  await sync.set({ channels: S.channels });
  const before = allVideos;
  allVideos = allVideos.filter((x) => !channelBlocked(x));
  const removed = before.length - allVideos.length;
  layout();
  toast(`“${v.channel}” gizlendi (${removed} video kaldırıldı).`, async () => {
    S.channels = S.channels.filter((c) => c !== name);
    await sync.set({ channels: S.channels });
    allVideos = before;
    layout();
  });
}

/* ================= Ayarlar ================= */
const CHECKS = ["enabled", "hideWatched", "hideShorts", "excludeSubs"];
const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function openSettings() {
  hidePeek();
  CHECKS.forEach((k) => ($(k).checked = !!S[k]));
  $("watchedThreshold").value = S.watchedThreshold;
  $("period").value = S.period;
  $("theme").value = S.theme;
  $("adventure").value = S.adventure;
  updateAdvLabel();
  $("escStatus").textContent = window.Escape ? Escape.status() : "";
  $("channels").value = S.channels.join("\n");
  $("keywords").value = S.keywords.join("\n");
  $("drawer").classList.add("open");
  $("drawer").setAttribute("aria-hidden", "false");
  $("scrim").classList.add("show");
}
function closeSettings() {
  $("drawer").classList.remove("open");
  $("drawer").setAttribute("aria-hidden", "true");
  $("scrim").classList.remove("show");
}

$("openSettings").addEventListener("click", openSettings);
$("closeSettings").addEventListener("click", closeSettings);
$("scrim").addEventListener("click", closeSettings);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeSettings(); hidePeek(); } });

$("saveSettings").addEventListener("click", async () => {
  const data = {
    watchedThreshold: Math.min(100, Math.max(1, parseInt($("watchedThreshold").value, 10) || 50)),
    period: $("period").value,
    theme: $("theme").value,
    adventure: parseInt($("adventure").value, 10),
    channels: lines($("channels").value),
    keywords: lines($("keywords").value)
  };
  CHECKS.forEach((k) => (data[k] = $(k).checked));
  await sync.set(data);
  closeSettings();
  rebuild(false);
  if (window.onGroupsSettings) window.onGroupsSettings();
});

$("clearSearches").addEventListener("click", async () => {
  await local.set("searches", []);
  toast("Kaydedilen aramalar silindi.");
});
$("clearLearning").addEventListener("click", async () => {
  learn = { imp: {}, src: {}, negCh: {}, negW: {} };
  await local.set("learn", learn);
  toast("Öneri hafızası sıfırlandı.");
});
$("clearDismissed").addEventListener("click", async () => {
  await local.set("dismissed", []);
  toast("“İlgilenmiyorum” listesi sıfırlandı.");
});
function updateAdvLabel() {
  const v = parseInt($("adventure").value, 10);
  $("advValue").textContent = v < 25 ? "Tanıdık — komşu konular" : v < 50 ? "Dengeli" : v < 75 ? "Meraklı — birkaç adım öteye" : "Maceracı — bambaşka alanlar da";
}
$("adventure").addEventListener("input", updateAdvLabel);
function setEscapeBtn() {
  const on = !!(window.Escape && Escape.isOn());
  const b = $("escapeBtn");
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.querySelector(".ei").textContent = on ? "←" : "↗";
  b.querySelector(".bl").textContent = on ? " Keşfe dön" : " Beni çıkar";
  b.title = on ? "Kaçış modunu kapat, normal Keşif raflarına dön" : "Öneriler bir konuya sıkıştıysa beni buradan çıkar";
  b.setAttribute("aria-label", on ? "Kaçış modunu kapat, Keşfe dön" : "Beni buradan çıkar");
}
$("escapeBtn").addEventListener("click", async () => {
  if (!window.Escape) return;
  await Escape.toggle();
  setEscapeBtn();
});

$("refresh").addEventListener("click", () => {
  if (window.groupsActive && window.groupsActive()) window.groupsRefresh();
  else rebuild(true);
});

rebuild(false);
