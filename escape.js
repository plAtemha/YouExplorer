// YouExplorer — Kaçış: öneriler bir nişe sıkıştığında seni oradan çıkarır
//
// 1) Nişi bulur: son gösterilen/açılan videoların ve geçmişinin başlıklarından (Türkçe gövdelemeli)
//    TF-IDF ile bir "şu anki ilgi merkezi" çıkarır; en baskın 3 kök nişi tarif eder.
// 2) Ne zaman kaçılacağını ölçer: daralma (gösterilenlerin ne kadarı aynı konuda) +
//    yorgunluk (gösterilenlerin ne kadarını açmıyorsun). İkisi birlikte artınca kaçış payı büyür.
// 3) Nereye kaçılacağını seçer (Maceracılık ayarına göre). Kaçış istekleri ÇEREZSİZ gider:
//    YouTube hesabına göre kişiselleştirme yapmaz, gerçekten dışarıdan bakar.
//    - Yukarı çık, yana kay: nişin YouTube kategorisinde ama niş kelimeleri olmadan ara
//    - Eski ilgiler: uzun süredir dokunmadığın aramalar ve geçmişteki konular
//    - Uzaklaşma yürüyüşü: her adımda mevcut nişe EN AZ benzeyen öneriye geçerek 2-3 adım yürü
//    - Format × Konu: "deniz feneri belgeseli", "saat restorasyon" gibi binlerce birleşim
//    - Vikipedi: rastgele bir makalenin başlığını YouTube'da ara
// 4) Kaliteye bakar: 5–35 dakikalık videoları öne alır, 2 dakikadan kısa ve 90 dakikadan uzun
//    videoları eler, çok az izlenmiş videoları geri plana iter.
// 5) Öğrenir: açtığın kaçış yönlerine geri döner, 8 kez gösterilip hiç açılmayan yönleri dinlendirir.
// 6) Saf Keşif: geçmiş/arama hiç yoksa ya da Maceracılık %100 ise rafların tamamını bu motor doldurur.
(() => {
  const CATS = {
    "Music": "müzik", "Education": "eğitim", "Science & Technology": "bilim teknoloji", "Gaming": "oyun",
    "Entertainment": "eğlence", "Comedy": "komedi", "Film & Animation": "film animasyon",
    "Howto & Style": "nasıl yapılır", "Sports": "spor", "Travel & Events": "seyahat",
    "Autos & Vehicles": "otomobil", "Pets & Animals": "hayvanlar", "News & Politics": "haber",
    "People & Blogs": "vlog", "Nonprofits & Activism": "gönüllülük"
  };

  // Format × Konu matrisi: 11 format × 120 konu ≈ 1.300 farklı kaçış araması
  const FORMATS = ["belgeseli", "nasıl yapılır", "tarihi", "bilimi", "restorasyon", "perde arkası",
    "nasıl çalışır", "yapım süreci", "mini belgesel", "sırları", "evrimi"];
  const TOPICS = [
    "deniz feneri", "saat", "kâğıt", "cam", "seramik", "bal arısı", "volkan", "kutup", "çöl", "mağara",
    "köprü", "tren", "denizaltı", "uçak", "roket", "kale", "kubbe", "antik kent", "harita", "matbaa",
    "yazı", "alfabe", "keman", "piyano", "davul", "org", "ses", "ışık", "renk", "boya",
    "heykel", "fotoğraf makinesi", "sinema", "animasyon", "çizgi roman", "satranç", "origami", "bahçe", "ağaç", "mantar",
    "peynir", "ekmek", "kahve", "çay", "baharat", "zeytin", "tuz", "çikolata", "dondurma", "makarna",
    "balina", "ahtapot", "karınca", "kurt", "at", "kartal", "papağan", "köpekbalığı", "mercan", "arı kovanı",
    "beyin", "uyku", "rüya", "hafıza", "kalp", "bağışıklık", "virüs", "DNA", "evrim", "dinozor",
    "fosil", "kara delik", "ay", "mars", "güneş", "kuyruklu yıldız", "iklim", "bulut", "yıldırım", "deprem",
    "nehir", "buzul", "yağmur ormanı", "savana", "metro", "gökdelen", "ahşap", "demir", "altın", "elmas",
    "para", "borsa", "ipek yolu", "osmanlı saray", "bizans", "piramit", "viking", "samuray", "maya uygarlığı", "antik yunan",
    "tipografi", "robot", "yapay zekâ", "bilgisayar", "internet", "telefon", "video oyunu", "bulmaca", "sonsuzluk", "zaman",
    "felsefe", "psikoloji", "ekonomi", "dil", "kaligrafi", "dokuma", "halı", "çömlek", "bıçak", "mum"
  ];
  const WIKI = "https://tr.wikipedia.org/api/rest_v1/page/random/summary";
  const DAY = 86400 * 1000;
  const SEARCH_SP = "EgIIBA%3D%3D"; // bu ay

  let on = false;                   // "Beni çıkar" modu açık mı (açıp kapatılır, kalıcı)
  let pure = false;                 // Saf Keşif: rafların tamamı bu motordan
  let state = null, buffer = [], filling = null, triedKeys = new Set();
  const watchCache = new Map();

  const cap = (s) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const recent = () => (learn.recent = learn.recent || []);
  const dirs = () => (learn.escDir = learn.escDir || {});

  /* ---------- Kayıt ---------- */
  function onImpression(v) {
    if (!v) return;
    const r = recent();
    r.push({ id: v.id, w: words4(v.title), c: norm(v.channel), t: Date.now(), o: 0 });
    if (r.length > 400) r.splice(0, r.length - 400);
    if (v.esc) bump(v.esc, false);
    saveLearning();
  }
  function onOpen(v) {
    const e = recent().slice().reverse().find((x) => x.id === v.id);
    if (e) e.o = 1;
    if (v.esc) bump(v.esc, true);
    saveLearning();
  }
  function failDir(dir) {
    const d = dirs()[dir.key] || { s: 0, o: 0, t: 0, spec: dir.spec, label: dir.label };
    d.f = (d.f || 0) + 1;
    d.t = Date.now();
    dirs()[dir.key] = d;
  }
  function bump(esc, opened) {
    const d = dirs()[esc.key] || { s: 0, o: 0, t: 0, spec: esc.spec, label: esc.label };
    if (opened) d.o++; else d.s++;
    d.t = Date.now();
    dirs()[esc.key] = d;
    const keys = Object.keys(dirs());
    if (keys.length > 300) keys.sort((a, b) => dirs()[a].t - dirs()[b].t).slice(0, keys.length - 300).forEach((k) => delete dirs()[k]);
  }
  const deadDir = (key) => { const d = dirs()[key]; return d && d.s + 2 * (d.f || 0) >= 8 && d.o === 0 && Date.now() - d.t < 3 * DAY; };

  /* ---------- Nişi ölç ---------- */
  function analyze() {
    const hist = (ctx && ctx.history) || [];
    const rec = recent().slice(-80);
    const docs = [...recent().slice(-200).map((x) => x.w), ...hist.map((v) => words4(v.title))];
    const df = new Map();
    docs.forEach((ws) => new Set(ws).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
    const N = docs.length || 1;
    const idf = (w) => Math.log((N + 1) / ((df.get(w) || 0) + 1)) + 1;
    const vec = (ws) => { const m = new Map(); ws.forEach((w) => m.set(w, (m.get(w) || 0) + idf(w))); return m; };

    const cen = new Map();
    const add = (ws, k) => vec(ws).forEach((x, w) => cen.set(w, (cen.get(w) || 0) + x * k));
    rec.forEach((x) => add(x.w, x.o ? 3 : 1));
    hist.slice(0, 30).forEach((v) => add(words4(v.title), 1.5));
    // en baskın kökler: çok geçen VE ayırt edici olanlar
    const freq = new Map();
    [...rec.map((x) => x.w), ...hist.slice(0, 30).map((v) => words4(v.title))]
      .forEach((ws) => new Set(ws).forEach((w) => freq.set(w, (freq.get(w) || 0) + 1)));
    const top = [...freq.entries()].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
    // kökün okunur hâli ("kamer" → "kamera"): geçmişteki başlıklardan
    const surface = new Map();
    hist.forEach((v) => stemPairs(v.title).forEach(([st, w]) => { if (!surface.has(st)) surface.set(st, w); }));
    const topLabel = top.map((w) => surface.get(w) || w);

    const items = [...rec.map((x) => x.w), ...hist.slice(0, 30).map((v) => words4(v.title))];
    // Shannon entropisi: her öğe en sık geçen köküne (konusuna) atanır;
    // çeşitlilik = H / log(min(n, 30)),  daralma = 1 − çeşitlilik   (0 = dağınık, 1 = tek konu)
    const labels = items.map((ws) => {
      let best = null, bc = -1;
      for (const w of ws) { const c = freq.get(w) || 0; if (c > bc) { bc = c; best = w; } }
      return best;
    }).filter(Boolean);
    const cnt = new Map();
    labels.forEach((l) => cnt.set(l, (cnt.get(l) || 0) + 1));
    let H = 0;
    cnt.forEach((c) => { const p = c / labels.length; H -= p * Math.log(p); });
    const Hmax = Math.log(Math.min(labels.length, 30));
    const diversity = labels.length >= 5 && Hmax > 0 ? Math.min(1, H / Hmax) : 1;
    const narrow = 1 - diversity;
    const opened = rec.filter((x) => x.o).length;
    const rate = rec.length ? opened / rec.length : 0;
    const fatigue = rec.length < 20 ? 0 : Math.max(0, Math.min(1, 1 - rate / 0.06));

    let adv = Math.max(0, Math.min(1, (S.adventure == null ? 40 : S.adventure) / 100));
    let share = 0.05 + adv * 0.25;                       // temel kaçış payı: %5 – %30
    // eşikler entropi ölçeğine göre: tek konuya yakın dağılım ≈ 0,75–1, dengeli dağılım ≈ 0,2–0,4
    const stuck = narrow > 0.45 && fatigue > 0.5;
    if (stuck) share += 0.12 + 0.2 * Math.min(1, (narrow - 0.45) / 0.3); // sıkıştıysan +%12 – %32
    if (on) { share = Math.max(share, 0.6); adv = Math.max(adv, 0.65); }
    if (pure) { share = 1; adv = Math.max(adv, 0.7); }
    share = Math.min(pure ? 1 : 0.7, share);
    state = { share, adv, narrow, fatigue, rate, top, topLabel, cen, vec, stuck, samples: rec.length, on, pure };
    return state;
  }

  function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    a.forEach((x, w) => { na += x * x; const y = b.get(w); if (y) dot += x * y; });
    b.forEach((y) => (nb += y * y));
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
  }
  const simToNiche = (v) => cosine(state.vec(words4(v.title)), state.cen);
  const touchesNiche = (v) => { const ws = words4(v.title); return state.top.some((w) => ws.includes(w)); };
  const topicInNiche = (q) => { const ws = words4(q); return state.top.some((w) => ws.includes(w)); };

  /* ---------- Kalite ---------- */
  // "12:34" / "1:02:03" → saniye; bilinmiyorsa null
  function lengthSec(len) {
    if (!len || !/^\d+(:\d+)+$/.test(len)) return null;
    return len.split(":").reduce((s, x) => s * 60 + parseInt(x, 10), 0);
  }
  // "1.234 görüntüleme", "5,3 B görüntüleme", "1,2 Mn görüntüleme", "12K views", "1.2M views" → sayı; bilinmiyorsa null
  function viewCount(meta) {
    const t = (meta || "").toLocaleLowerCase("tr");
    const en = /\bviews?\b/.test(t);
    const m = t.match(/([\d.,]+)\s*(b|bin|mn|milyon|mr|milyar|k|m|b)?\s*(görüntüleme|izlenme|views?)/);
    if (!m) return null;
    let num = m[1];
    num = en ? num.replace(/,/g, "") : num.replace(/\./g, "").replace(",", ".");
    let n = parseFloat(num);
    if (!isFinite(n)) return null;
    const u = m[2] || "";
    const mult = en
      ? { k: 1e3, m: 1e6, b: 1e9 }[u] || 1
      : { b: 1e3, bin: 1e3, mn: 1e6, milyon: 1e6, mr: 1e9, milyar: 1e9 }[u] || 1;
    return Math.round(n * mult);
  }
  // "3 gün önce", "2 hafta önce", "5 years ago" → saniye; bilinmiyorsa null
  const AGE_UNITS = [[/saniye|second/, 1], [/dakika|minute/, 60], [/saat|hour/, 3600], [/gün|day/, 86400],
    [/hafta|week/, 604800], [/ay\b|month/, 2592000], [/yıl|year/, 31536000]];
  function ageSec(meta) {
    const t = (meta || "").toLocaleLowerCase("tr");
    const m = t.match(/(\d+)\s*(saniye|dakika|saat|gün|hafta|ay\b|yıl|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s*(önce|ago)/);
    if (!m) return null;
    for (const [re, sec] of AGE_UNITS) if (re.test(m[2])) return parseInt(m[1], 10) * sec;
    return null;
  }
  // null = ele; sayı = ek puan (pick() içindeki yenilik puanına eklenir)
  function quality(v) {
    let q = 0;
    const sec = lengthSec(v.length);
    if (sec != null) {
      if (sec < 120 || sec > 5400) return null;       // 2 dk'dan kısa / 90 dk'dan uzun: ele
      if (sec >= 300 && sec <= 2100) q += 1;          // 5–35 dk: öne al
      else if (sec < 300) q -= 0.4;                   // 2–5 dk: biraz geri
      else q -= 0.2;                                  // 35–90 dk: biraz geri
    }
    const views = viewCount(v.meta), age = ageSec(v.meta);
    if (views != null && age != null) {
      // günlük izlenme hızı: dün yüklenip 1.500 izlenen, 5 yıllık 3.000 izlenenden iyi sinyaldir
      // puan = log10(günlük izlenme + 1) − 2   →  100/gün: 0 · 10/gün: −1 · 1000/gün: +1  (sınır: −1,5 … +0,6)
      const perDay = views / Math.max(1, age / 86400);
      q += Math.max(-1.5, Math.min(0.6, Math.log10(perDay + 1) - 2));
    } else if (views != null) {                       // yükleme tarihi bilinmiyorsa eski kural
      if (views < 2000) q -= 1.5;
      else if (views < 10000) q -= 0.3;
      else if (views >= 100000) q += 0.4;
    }
    return q;
  }

  /* ---------- Kaçış yönleri (hepsi çerezsiz) ---------- */
  async function watchInfo(id) {
    if (watchCache.has(id)) return watchCache.get(id);
    let html = "";
    try { html = await ytAnonText(`/watch?v=${encodeURIComponent(id)}`); } catch (e) {}
    const data = initialData(html); // okunamazsa oturumlu isteğe DÜŞÜLMEZ (YouTube geçmişi kirlenmesin)
    const m = html.match(/"category"\s*:\s*"([^"]+)"/);
    const info = { category: m ? m[1] : "", related: parseVideos(data).filter((v) => v.id !== id) };
    watchCache.set(id, info);
    return info;
  }

  const minusTop = () => state.topLabel.map((w) => "-" + w).join(" ");

  async function dirUpSideways() {
    const h = (ctx && ctx.history) || [];
    const seed = h[Math.floor(Math.random() * Math.min(10, h.length))];
    if (!seed) return null;
    const info = await watchInfo(seed.id);
    const cat = CATS[info.category];
    if (!cat) return null;
    return { key: "up:" + cat + ":" + state.top.join(","), spec: { t: "search", q: `${cat} ${minusTop()}`.trim() },
      label: `${cap(cat)} dünyasının başka bir köşesi` };
  }

  async function dirOldInterest() {
    const old = ((ctx && ctx.searches) || []).filter((s) => Date.now() - (s.t || 0) > 14 * DAY && !topicInNiche(s.q));
    if (old.length) { const s = rand(old); return { key: "old:" + norm(s.q), spec: { t: "search", q: s.q }, label: `Bir süredir bakmadığın: ${s.q}` }; }
    // geçmişin eski ucundaki, nişte olmayan kelimeler (okunur hâliyle)
    const tail = ((ctx && ctx.history) || []).slice(-25).flatMap((v) => stemPairs(v.title)).filter(([st]) => !state.top.includes(st));
    if (!tail.length) return null;
    const w = rand(tail)[1];
    return { key: "old:" + w, spec: { t: "search", q: w }, label: `Eskiden ilgilendiğin: ${w}` };
  }

  async function dirWalk(hops) {
    let pool = allVideos.filter((v) => !v.esc).slice(-30);
    if (!pool.length) pool = allVideos.slice(-30);                 // Saf Keşif'te raflar zaten kaçış
    if (!pool.length) pool = ((ctx && ctx.history) || []).slice(0, 10);
    let seed = rand(pool);
    if (!seed) return null;
    for (let i = 0; i < hops; i++) {
      const info = await watchInfo(seed.id);
      const c = info.related.filter((v) => !ctx.watched.has(v.id) && !v.isShort)
        .map((v) => ({ v, s: simToNiche(v) })).sort((a, b) => a.s - b.s).slice(0, 3);
      if (!c.length) break;
      seed = rand(c).v;
    }
    return { key: "walk:" + seed.id, spec: { t: "related", id: seed.id }, label: `Nişten ${hops} adım uzaklaşarak bulundu` };
  }

  // Format × Konu: her seferinde yeni bir birleşim, nişe değenler ve dinlendirilenler atlanır
  async function dirMatrix() {
    for (let i = 0; i < 8; i++) {
      const topic = rand(TOPICS), format = rand(FORMATS);
      const key = "mx:" + norm(topic) + "|" + norm(format);
      if (topicInNiche(topic) || deadDir(key)) continue;
      const q = `${topic} ${format}`;
      return { key, spec: { t: "search", q }, label: `Bambaşka bir şey: ${q}` };
    }
    return null;
  }

  // Vikipedi'den rastgele bir makale başlığı; ağ/API hatasında sessizce null döner (başka yöne düşülür)
  async function dirWiki() {
    for (let i = 0; i < 3; i++) {
      let j = null;
      try {
        const r = await fetch(WIKI, { credentials: "omit", cache: "no-store", headers: { accept: "application/json" } });
        if (!r.ok) return null;
        j = await r.json();
      } catch (e) { return null; }
      if (!j || j.type === "disambiguation") continue;
      const t = String(j.title || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/_/g, " ").trim();
      if (t.length < 3 || /^\d/.test(t) || /listesi|anlam ayrımı|^vikipedi/i.test(t) || topicInNiche(t)) continue;
      const key = "wiki:" + norm(t);
      if (deadDir(key)) continue;
      return { key, spec: { t: "search", q: t }, label: `Vikipedi'den rastgele: ${t}` };
    }
    return null;
  }

  // Bu ayarda kullanılabilir kaçış yöntemleri (ağırlık = Maceracılık'a göre önsel tercih)
  function availableMethods() {
    const a = state.adv;
    const hasHist = !!(ctx && ctx.history && ctx.history.length);
    const hasSearch = !!(ctx && ctx.searches && ctx.searches.length);
    const m = [];
    if (!pure) {
      if (hasHist) m.push({ name: "up", w: 1.0, fn: dirUpSideways });
      if (hasHist || hasSearch) m.push({ name: "old", w: 0.8, fn: dirOldInterest });
    } else if (hasSearch) {
      m.push({ name: "old", w: 0.3, fn: dirOldInterest });
    }
    if (a >= 0.35 && (allVideos.length || hasHist)) m.push({ name: "walk", w: a * (pure ? 0.7 : 1), fn: () => dirWalk(a > 0.7 ? 3 : 2) });
    if (a > 0.7 || pure) {
      m.push({ name: "mx", w: pure ? 1.2 : (a - 0.5) * 2, fn: dirMatrix });
      m.push({ name: "wiki", w: pure ? 0.8 : (a - 0.5) * 1.4, fn: dirWiki });
    }
    if (!m.length) m.push({ name: "mx", w: 1, fn: dirMatrix });
    return m;
  }

  /* Thompson örneklemesi ("çok kollu haydut"):
     her kol için  θ ~ Beta(açılma + 1, gösterim − açılma + 1),  en büyük θ seçilir.
     Kollar: (1) yöntemler — yeni bir yön üretir; istatistiği o yöntemin tüm yönlerinin toplamı,
             örnek Maceracılık ağırlığıyla çarpılır;  (2) daha önce en az bir kez açtığın belirli yönler.
     Az denenen kollar belirsiz olduğu için arada şans bulur; işe yarayanlar giderek daha sık seçilir.
     Hiç video getirmeyen deneme de "başarısızlık" sayılır (f); yoksa boş dönen bir yöntem
     hiç gösterilmediği için sonsuza dek "umut verici" görünür ve tekrar tekrar seçilirdi. */
  function gauss() {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function gammaSample(k) {                       // Marsaglia–Tsang
    if (k < 1) return gammaSample(k + 1) * Math.pow(Math.random(), 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = gauss(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = Math.random();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  function betaSample(a, b) { const x = gammaSample(a), y = gammaSample(b); return x / (x + y); }

  function chooseArm() {
    const methods = availableMethods();
    const maxW = Math.max(...methods.map((m) => m.w));
    const arms = [];
    for (const m of methods) {
      let s = 0, o = 0;
      Object.entries(dirs()).forEach(([k, d]) => { if (k.startsWith(m.name + ":")) { s += d.s + 2 * (d.f || 0); o += d.o; } });
      arms.push({ kind: "method", m, theta: betaSample(o + 1, Math.max(0, s - o) + 1) * (m.w / maxW) });
    }
    Object.entries(dirs()).forEach(([k, d]) => {
      if (d.o > 0 && !deadDir(k) && methods.some((m) => k.startsWith(m.name + ":")))
        arms.push({ kind: "dir", key: k, d, theta: betaSample(d.o + 1, Math.max(0, d.s + 2 * (d.f || 0) - d.o) + 1) });
    });
    arms.sort((x, y) => y.theta - x.theta);
    return arms[0];
  }
  async function nextDirection() {
    const arm = chooseArm();
    if (arm.kind === "dir") return { key: arm.key, spec: arm.d.spec, label: arm.d.label.replace(/ · beğendiğin yön$/, "") + " · beğendiğin yön" };
    return arm.m.fn();
  }

  async function fetchDirection(dir) {
    let list;
    if (dir.spec.t === "related") list = (await watchInfo(dir.spec.id)).related;
    else list = parseVideos(await ytAnonData(`/results?search_query=${encodeURIComponent(dir.spec.q)}&sp=${SEARCH_SP}`));
    const maxSim = 0.12 + (1 - state.adv) * 0.25;  // tanıdık: komşu konular serbest · maceracı: sadece uzak olanlar
    const qmap = new Map();
    list = list.filter((v) => {
      if (touchesNiche(v) || simToNiche(v) > maxSim) return false;
      const q = quality(v);
      if (q == null) return false;                    // çok kısa / çok uzun
      qmap.set(v.id, q);
      return true;
    });
    const big = state.share > 0.3;
    const picked = pick(list, (v) => qmap.get(v.id) || 0, { esc: true }).slice(0, state.share > 0.5 ? 14 : big ? 12 : 6);
    picked.forEach((v) => { v.esc = { key: dir.key, spec: dir.spec, label: dir.label, pure }; shown.add(v.id); });
    return picked;
  }

  async function refill(need, gen) {
    let tries = 0;
    const maxTries = pure || state.share > 0.5 ? 20 : state.share > 0.3 ? 16 : 6;
    while (buffer.length < need && tries < maxTries) {
      tries++;
      if (gen !== generation) return;
      let dir = null;
      try {
        dir = await nextDirection();
      } catch (e) { dir = null; }
      if (!dir || deadDir(dir.key)) continue;
      if (triedKeys.has(dir.key)) { failDir(dir); continue; }   // bu dizmede zaten denendi
      triedKeys.add(dir.key);
      let got = [];
      try { got = await fetchDirection(dir); } catch (e) {}
      if (!got.length) failDir(dir);
      buffer.push(...got);
    }
  }

  /* ---------- Raflara karıştır ---------- */
  // Bekletilen videolar, beklerken verilen kararlara göre yeniden süzülür
  // ("İlgilenmiyorum", "Kanalı gizle", gizli kelimeler, 3 kez reddedilen kanallar)
  const stillOk = (v) => !ctx.dismissed.has(v.id) && !ctx.watched.has(v.id) && !hardSkip(v) && !channelBlocked(v) && !keywordBlocked(v);

  async function mix(merged, gen) {
    if (!ctx || !merged.length) return merged;
    if (!state) analyze();
    const share = Math.min(0.7, state.share);
    const k = Math.max(0, Math.round(merged.length * share / (1 - share)));
    if (!k) return merged;
    if (buffer.length < k) {
      const p = refill(k, gen);
      // mod açıksa ya da sıkışmışsan ilk raflar da kaçışları bekler; yoksa ilk raflar beklemez
      if (allVideos.length || on || state.stuck) await p; else { filling = p; }
    }
    if (gen !== generation) return merged;
    buffer = buffer.filter(stillOk);
    const esc = buffer.splice(0, k);
    const out = merged.slice();
    esc.forEach((v, i) => {
      const base = Math.round((i + 1) * (out.length + 1) / (esc.length + 1));
      const pos = Math.max(0, Math.min(out.length, base + Math.floor(Math.random() * 3) - 1));
      out.splice(pos, 0, v);
    });
    return out;
  }

  // Saf Keşif: rafların tamamı için bir parti (geçmiş/arama gerekmez)
  async function pureBatch(n, gen) {
    if (!state) analyze();
    buffer = buffer.filter(stillOk);
    if (buffer.length < n) await refill(n, gen);
    if (gen !== generation) return [];
    buffer = buffer.filter(stillOk);
    return buffer.splice(0, n);
  }

  /* ---------- Mod ---------- */
  function reset(opts = {}) {
    buffer = []; filling = null; triedKeys = new Set();
    pure = !!opts.pure;
    analyze();
  }

  async function load() { on = !!(await local.get("escapeOn", false)); return on; }

  // "Beni çıkar" ↔ "Keşfe dön": açılıp kapanır, açık kaldığı sürece her dizmede geçerli
  async function toggle() {
    const label = state && state.topLabel.length ? state.topLabel.join(", ") : "";
    on = !on;
    await local.set("escapeOn", on);
    rebuild(false);
    if (on) toast(label ? `Kaçış modu açık: seni “${label}” dışına çıkarıyorum. Kaçışlar etiketli.` : "Kaçış modu açık: seni farklı yerlere götürüyorum. Kaçışlar etiketli.");
    else toast("Kaçış modu kapandı, normal Keşif raflarına döndün.");
    return on;
  }

  function status() {
    if (!ctx) return "Raflar dizilince hesaplanır.";
    const s = analyze();
    if (s.pure) return "Saf Keşif modundasın: raflar geçmişinden bağımsız olarak, çerezsiz aramalarla ve kalite filtresinden geçen videolarla dolduruluyor.";
    if (s.samples < 20 && !s.top.length) return "Henüz yeterli veri yok. Birkaç raf gezdikçe nişini ölçmeye başlayacağım.";
    const niche = s.topLabel.length ? s.topLabel.join(" · ") : "belirgin bir konu yok";
    const narrow = s.narrow > 0.6 ? "dar" : s.narrow > 0.4 ? "orta" : "geniş";
    const tired = s.samples >= 20 ? `, açma oranın %${Math.round(s.rate * 100)}` : "";
    return `Şu an en çok: ${niche}. Çeşitlilik ${narrow} (puan %${Math.round((1 - s.narrow) * 100)})${tired}. ` +
      (s.on ? "Kaçış modu açık. " : s.stuck ? "Sıkışmış görünüyorsun, kaçışlar artırıldı. " : "") +
      `Kaçış payı: %${Math.round(s.share * 100)}.`;
  }

  window.Escape = {
    mix, pureBatch, reset, load, toggle, onImpression, onOpen, status,
    isOn: () => on, isPure: () => pure,
    _state: () => state, _buffer: () => buffer, _quality: quality, _views: viewCount, _age: ageSec,
    _beta: betaSample, _arm: () => { if (!state) analyze(); const a = chooseArm(); return a.kind === "dir" ? a.key : a.m.name; }
  };
})();
