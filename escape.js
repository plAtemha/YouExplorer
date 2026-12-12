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
//    - Rastgele konu: eklentinin İÇİNDE gelen geniş bir konu listesinden (dışarıya istek yok)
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
  // Rastgele keşif konuları: eklentiyle birlikte gelir, hiçbir dış siteye sorulmaz (veri bilgisayarda kalır)
  const RANDOM_TOPICS = [
    "Göbeklitepe", "Kapadokya peribacaları", "Efes antik kenti", "Truva", "Sümela manastırı", "Ani harabeleri", "Nemrut dağı", "Pamukkale travertenleri",
    "Mimar Sinan", "Piri Reis haritası", "Cezeri robotları", "Uluğ Bey rasathanesi", "İbn-i Sina", "Hezarfen Ahmed Çelebi", "Katip Çelebi", "Evliya Çelebi seyahatnamesi",
    "ebru sanatı", "hat sanatı", "çini", "telkari", "bakır işçiliği", "cam üfleme", "ahşap oymacılığı", "kilim dokuma",
    "Karagöz Hacivat", "meddah", "aşık geleneği", "bağlama yapımı", "ney", "kanun", "makam müziği", "mehter",
    "Antikythera düzeneği", "Rosetta taşı", "Voynich el yazması", "Stonehenge", "Machu Picchu", "Angkor Wat", "Petra", "Çin seddi",
    "Titanik", "Apollo 11", "Voyager uzay aracı", "Hubble teleskobu", "James Webb teleskobu", "Uluslararası Uzay İstasyonu", "Mars keşif aracı", "Rosetta sondası",
    "kuantum dolanıklık", "Schrödinger'in kedisi", "görelilik teorisi", "entropi", "kaos teorisi", "fraktal", "altın oran", "asal sayılar",
    "Fibonacci dizisi", "Möbius şeridi", "Monty Hall problemi", "oyun teorisi", "Turing makinesi", "Enigma makinesi", "kriptografi", "blok zinciri",
    "fotosentez", "mitokondri", "CRISPR", "aşı tarihi", "penisilinin keşfi", "insan genom projesi", "kök hücre", "biyolüminesans",
    "tardigrad", "ahtapot zekâsı", "karga zekâsı", "göçmen kuşlar", "kelebek göçü", "mercan resifleri", "derin deniz canlıları", "mantar ağları",
    "Mariana çukuru", "Sahra çölü", "Amazon ormanları", "Antarktika", "Himalayalar", "İzlanda volkanları", "kuzey ışıkları", "Yellowstone",
    "Kanal İstanbul", "Boğaziçi köprüsü", "Marmaray", "Süveyş kanalı", "Panama kanalı", "Hoover barajı", "Burj Khalifa", "Japon hızlı treni",
    "saat kulesi mekanizması", "buhar makinesi", "matbaa tarihi", "telgraf", "radyo tarihi", "transistör", "mikroçip üretimi", "lazer",
    "origami mühendisliği", "Rubik küpü", "satranç tarihi", "go oyunu", "tavla tarihi", "domino etkisi", "Lego tarihi", "yo-yo fiziği",
    "Rönesans", "Barok sanat", "empresyonizm", "kübizm", "Bauhaus", "Art Nouveau", "Japon ahşap baskısı", "mozaik sanatı",
    "Leonardo da Vinci", "Michelangelo", "Van Gogh", "Frida Kahlo", "Escher", "Hokusai", "Osman Hamdi Bey", "Abidin Dino",
    "sessiz sinema", "Charlie Chaplin", "stop motion", "Studio Ghibli", "Yeşilçam", "film müziği", "ses efekti yapımı", "kurgu sanatı",
    "Bach", "Mozart", "Beethoven", "caz tarihi", "blues", "flamenko", "Itri", "Neşet Ertaş",
    "ekmek mayası", "Türk kahvesi", "lokum", "baklava", "fermantasyon", "peynir yapımı", "zeytinyağı üretimi", "çay hasadı",
    "Japon bahçesi", "bonsai", "hidroponik tarım", "arıcılık", "permakültür", "tohum bankası", "lale çılgınlığı", "safran",
    "Osmanlı saray mutfağı", "İpek Yolu kervansarayları", "Lidyalılar ve para", "Hititler", "Urartular", "Frigler", "Göktürk yazıtları", "Malazgirt",
    "Vikingler", "Moğol İmparatorluğu", "Roma su kemerleri", "Mısır hiyeroglifleri", "Maya takvimi", "İnka yolları", "Sümerler", "Babil",
    "uyku bilimi", "rüya araştırmaları", "bilişsel önyargılar", "hafıza sarayı", "dil öğrenme bilimi", "müzik ve beyin", "renk psikolojisi", "akış hali",
    "minimalist yaşam", "stoacılık", "Sokrates", "Platon'un mağarası", "Farabi", "Mevlana", "Yunus Emre", "Spinoza",
    "deniz feneri bekçileri", "posta tarihi", "pul koleksiyonu", "eski haritalar", "kitap ciltleme", "kaligrafi kalemi", "dolma kalem", "mekanik klavye",
    "saatçilik", "kemancılık", "gemi maketi", "minyatür modelcilik", "demircilik", "bıçak yapımı", "deri işçiliği", "seramik çarkı"
  ];
  const DAY = 86400 * 1000;
  const SEARCH_SP = "EgIIBA%3D%3D"; // bu ay

  let on = false;                   // "Beni çıkar" modu açık mı (açıp kapatılır, kalıcı)
  let pure = false;                 // Saf Keşif: rafların tamamı bu motordan
  let state = null, buffer = [], filling = null;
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
  function bump(esc, opened) {
    const d = dirs()[esc.key] || { s: 0, o: 0, t: 0, spec: esc.spec, label: esc.label };
    if (opened) d.o++; else d.s++;
    d.t = Date.now();
    dirs()[esc.key] = d;
    const keys = Object.keys(dirs());
    if (keys.length > 300) keys.sort((a, b) => dirs()[a].t - dirs()[b].t).slice(0, keys.length - 300).forEach((k) => delete dirs()[k]);
  }
  const deadDir = (key) => { const d = dirs()[key]; return d && d.s >= 8 && d.o === 0 && Date.now() - d.t < 3 * DAY; };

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
    const narrow = items.length && top.length ? items.filter((ws) => ws.some((w) => top.includes(w))).length / items.length : 0;
    const opened = rec.filter((x) => x.o).length;
    const rate = rec.length ? opened / rec.length : 0;
    const fatigue = rec.length < 20 ? 0 : Math.max(0, Math.min(1, 1 - rate / 0.06));

    let adv = Math.max(0, Math.min(1, (S.adventure == null ? 40 : S.adventure) / 100));
    let share = 0.05 + adv * 0.25;                       // temel kaçış payı: %5 – %30
    const stuck = narrow > 0.5 && fatigue > 0.5;
    if (stuck) share += 0.12 + 0.2 * Math.min(1, (narrow - 0.5) / 0.4); // sıkıştıysan +%12 – %32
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
    const views = viewCount(v.meta);
    if (views != null) {
      if (views < 2000) q -= 1.5;                     // çok az izlenmiş: geri plana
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

  // Rastgele bir konu: eklentinin içindeki listeden; dışarıya hiçbir istek atılmaz
  async function dirRandom() {
    for (let i = 0; i < 6; i++) {
      const t = rand(RANDOM_TOPICS);
      const key = "rnd:" + norm(t);
      if (topicInNiche(t) || deadDir(key)) continue;
      return { key, spec: { t: "search", q: t }, label: `Rastgele bir konu: ${t}` };
    }
    return null;
  }

  function chooseMaker() {
    const a = state.adv;
    const hasHist = !!(ctx && ctx.history && ctx.history.length);
    const hasSearch = !!(ctx && ctx.searches && ctx.searches.length);
    const opts = [];
    if (!pure) {
      if (hasHist) opts.push([1.0, dirUpSideways]);
      if (hasHist || hasSearch) opts.push([0.8, dirOldInterest]);
    } else if (hasSearch) {
      opts.push([0.3, dirOldInterest]);
    }
    if (a >= 0.35 && (allVideos.length || hasHist)) opts.push([a * (pure ? 0.7 : 1), () => dirWalk(a > 0.7 ? 3 : 2)]);
    if (a > 0.7 || pure) {
      opts.push([pure ? 1.2 : (a - 0.5) * 2, dirMatrix]);
      opts.push([pure ? 0.8 : (a - 0.5) * 1.4, dirRandom]);
    }
    if (!opts.length) opts.push([1, dirMatrix]);
    const sum = opts.reduce((s, o) => s + o[0], 0);
    let r = Math.random() * sum;
    for (const [w, f] of opts) { if ((r -= w) <= 0) return f; }
    return opts[0][1];
  }

  // Daha önce açtığın kaçış yönleri (biraz rastgelelikle, Thompson örneklemesine benzer)
  function goodDirection() {
    const good = Object.entries(dirs()).filter(([k, d]) => d.o > 0 && !deadDir(k))
      .map(([k, d]) => ({ k, d, score: (d.o + 1) / (d.s + 2) + Math.random() * 0.15 }))
      .sort((x, y) => y.score - x.score);
    if (!good.length) return null;
    const { k, d } = good[0];
    return { key: k, spec: d.spec, label: d.label.replace(/ · beğendiğin yön$/, "") + " · beğendiğin yön" };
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
    const picked = pick(list, (v) => qmap.get(v.id) || 0).slice(0, big ? 10 : 6);
    picked.forEach((v) => { v.esc = { key: dir.key, spec: dir.spec, label: dir.label, pure }; shown.add(v.id); });
    return picked;
  }

  async function refill(need, gen) {
    let tries = 0;
    const maxTries = pure || state.share > 0.5 ? 16 : state.share > 0.3 ? 12 : 6;
    while (buffer.length < need && tries < maxTries) {
      tries++;
      if (gen !== generation) return;
      let dir = null;
      try {
        dir = Math.random() < 0.4 ? goodDirection() : null;
        if (!dir) dir = await chooseMaker()();
      } catch (e) { dir = null; }
      if (!dir || deadDir(dir.key)) continue;
      try { buffer.push(...(await fetchDirection(dir))); } catch (e) {}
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
    buffer = []; filling = null;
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
    const narrow = s.narrow > 0.65 ? "dar" : s.narrow > 0.45 ? "orta" : "geniş";
    const tired = s.samples >= 20 ? `, açma oranın %${Math.round(s.rate * 100)}` : "";
    return `Şu an en çok: ${niche}. Çeşitlilik ${narrow} (%${Math.round(s.narrow * 100)} aynı konuda)${tired}. ` +
      (s.on ? "Kaçış modu açık. " : s.stuck ? "Sıkışmış görünüyorsun, kaçışlar artırıldı. " : "") +
      `Kaçış payı: %${Math.round(s.share * 100)}.`;
  }

  window.Escape = {
    mix, pureBatch, reset, load, toggle, onImpression, onOpen, status,
    isOn: () => on, isPure: () => pure,
    _state: () => state, _buffer: () => buffer, _quality: quality, _views: viewCount
  };
})();
