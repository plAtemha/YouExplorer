// YouExplorer — Kaçış: öneriler bir nişe sıkıştığında seni oradan çıkarır
//
// 1) Nişi bulur: son gösterilen/açılan videoların ve geçmişinin başlıklarından TF-IDF ile
//    bir "şu anki ilgi merkezi" çıkarır; en baskın 3 kelime nişi tarif eder.
// 2) Ne zaman kaçılacağını ölçer: daralma (gösterilenlerin ne kadarı aynı konuda) +
//    yorgunluk (gösterilenlerin ne kadarını açmıyorsun). İkisi birlikte artınca kaçış payı büyür.
// 3) Nereye kaçılacağını seçer (Maceracılık ayarına göre):
//    - Yukarı çık, yana kay: nişin YouTube kategorisinde ama niş kelimeleri olmadan ara
//    - Eski ilgiler: uzun süredir dokunmadığın aramalar ve geçmişteki konular
//    - Uzaklaşma yürüyüşü: her adımda mevcut nişe EN AZ benzeyen öneriye geçerek 2-3 adım yürü
//    - Bambaşka: hiç ilgilenmediğin bir alandan güncel videolar
// 4) Öğrenir: açtığın kaçış yönlerine geri döner, 8 kez gösterilip hiç açılmayan yönleri dinlendirir.
(() => {
  const CATS = {
    "Music": "müzik", "Education": "eğitim", "Science & Technology": "bilim teknoloji", "Gaming": "oyun",
    "Entertainment": "eğlence", "Comedy": "komedi", "Film & Animation": "film animasyon",
    "Howto & Style": "nasıl yapılır", "Sports": "spor", "Travel & Events": "seyahat",
    "Autos & Vehicles": "otomobil", "Pets & Animals": "hayvanlar", "News & Politics": "haber",
    "People & Blogs": "vlog", "Nonprofits & Activism": "gönüllülük"
  };
  const FAR = ["belgesel", "uzay", "tarih", "doğa belgeseli", "yemek tarifi", "mimari", "felsefe", "sanat",
    "seyahat vlog", "el işi", "bahçecilik", "psikoloji", "ekonomi", "dil öğrenme", "müzik teorisi",
    "fotoğrafçılık", "astronomi", "matematik", "arkeoloji", "mühendislik", "oyun tasarımı", "kısa film",
    "stand up", "okyanus", "antik uygarlıklar", "bilim deneyleri", "minimalizm", "kahve"];
  const DAY = 86400 * 1000;
  const SEARCH_SP = "EgIIBA%3D%3D"; // bu ay

  let boostNext = false, boost = false;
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
    if (keys.length > 200) keys.sort((a, b) => dirs()[a].t - dirs()[b].t).slice(0, keys.length - 200).forEach((k) => delete dirs()[k]);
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
    // en baskın kelimeler: çok geçen VE ayırt edici olanlar
    const freq = new Map();
    [...rec.map((x) => x.w), ...hist.slice(0, 30).map((v) => words4(v.title))]
      .forEach((ws) => new Set(ws).forEach((w) => freq.set(w, (freq.get(w) || 0) + 1)));
    const top = [...freq.entries()].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);

    const items = [...rec.map((x) => x.w), ...hist.slice(0, 30).map((v) => words4(v.title))];
    const narrow = items.length && top.length ? items.filter((ws) => ws.some((w) => top.includes(w))).length / items.length : 0;
    const opened = rec.filter((x) => x.o).length;
    const rate = rec.length ? opened / rec.length : 0;
    const fatigue = rec.length < 20 ? 0 : Math.max(0, Math.min(1, 1 - rate / 0.06));

    let adv = Math.max(0, Math.min(1, (S.adventure == null ? 40 : S.adventure) / 100));
    let share = 0.05 + adv * 0.25;                       // temel kaçış payı: %5 – %30
    const stuck = narrow > 0.5 && fatigue > 0.5;
    if (stuck) share += 0.12 + 0.2 * Math.min(1, (narrow - 0.5) / 0.4); // sıkıştıysan +%12 – %32
    if (boost) { share = Math.max(share, 0.6); adv = Math.max(adv, 0.65); }
    share = Math.min(0.7, share);
    state = { share, adv, narrow, fatigue, rate, top, cen, vec, stuck, samples: rec.length };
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

  /* ---------- Kaçış yönleri ---------- */
  async function watchInfo(id) {
    if (watchCache.has(id)) return watchCache.get(id);
    const html = await ytText(`/watch?v=${encodeURIComponent(id)}`);
    const m = html.match(/"category"\s*:\s*"([^"]+)"/);
    const info = { category: m ? m[1] : "", related: parseVideos(initialData(html)).filter((v) => v.id !== id) };
    watchCache.set(id, info);
    return info;
  }

  const minusTop = () => state.top.map((w) => "-" + w).join(" ");

  async function dirUpSideways() {
    const seed = (ctx.history || [])[Math.floor(Math.random() * Math.min(10, (ctx.history || []).length))];
    if (!seed) return null;
    const info = await watchInfo(seed.id);
    const cat = CATS[info.category];
    if (!cat) return null;
    return { key: "up:" + cat + ":" + state.top.join(","), spec: { t: "search", q: `${cat} ${minusTop()}`.trim() },
      label: `${cap(cat)} dünyasının başka bir köşesi` };
  }

  async function dirOldInterest() {
    const old = (ctx.searches || []).filter((s) => Date.now() - (s.t || 0) > 14 * DAY && !state.top.some((w) => norm(s.q).includes(w)));
    if (old.length) { const s = rand(old); return { key: "old:" + norm(s.q), spec: { t: "search", q: s.q }, label: `Bir süredir bakmadığın: ${s.q}` }; }
    // geçmişin eski ucundaki, nişte olmayan kelimeler
    const tail = (ctx.history || []).slice(-25).flatMap((v) => words4(v.title)).filter((w) => !state.top.includes(w));
    if (!tail.length) return null;
    const w = rand(tail);
    return { key: "old:" + w, spec: { t: "search", q: w }, label: `Eskiden ilgilendiğin: ${w}` };
  }

  async function dirWalk(hops) {
    let pool = allVideos.filter((v) => !v.esc).slice(-30);
    if (!pool.length) pool = (ctx.history || []).slice(0, 10);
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

  async function dirFar() {
    const opts = FAR.filter((q) => !state.top.some((w) => norm(q).includes(w)) && !deadDir("far:" + q));
    if (!opts.length) return null;
    const q = rand(opts);
    return { key: "far:" + q, spec: { t: "search", q }, label: `Bambaşka bir şey: ${q}` };
  }

  function chooseMaker() {
    const a = state.adv;
    const opts = [[1.0, dirUpSideways], [0.8, dirOldInterest]];
    if (a >= 0.35) opts.push([a, () => dirWalk(a > 0.7 ? 3 : 2)]);
    if (a > 0.7) opts.push([(a - 0.5) * 2, dirFar]);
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
    else list = parseVideos(await ytData(`/results?search_query=${encodeURIComponent(dir.spec.q)}&sp=${SEARCH_SP}`));
    const maxSim = 0.12 + (1 - state.adv) * 0.25;  // tanıdık: komşu konular serbest · maceracı: sadece uzak olanlar
    list = list.filter((v) => !touchesNiche(v) && simToNiche(v) <= maxSim);
    const picked = pick(list).slice(0, state.share > 0.3 ? 10 : 6);
    picked.forEach((v) => { v.esc = { key: dir.key, spec: dir.spec, label: dir.label }; shown.add(v.id); });
    return picked;
  }

  async function refill(need, gen) {
    let tries = 0;
    const maxTries = state.share > 0.3 ? 12 : 6;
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
  async function mix(merged, gen) {
    if (!ctx || !merged.length) return merged;
    if (!state) analyze();
    const share = state.share;
    const k = Math.max(0, Math.round(merged.length * share / (1 - share)));
    if (!k) return merged;
    if (buffer.length < k) {
      const p = refill(k, gen);
      // ilk raflar beklemesin: o zaman kaçışlar sonraki raflara karışır
      // "Beni çıkar" denince ya da sıkışmışsan ilk raflar da kaçışları bekler
      if (allVideos.length || boost || state.stuck) await p; else { filling = p; }
    }
    if (gen !== generation) return merged;
    const esc = buffer.splice(0, k).filter((v) => !ctx.dismissed.has(v.id));
    const out = merged.slice();
    esc.forEach((v, i) => {
      const base = Math.round((i + 1) * (out.length + 1) / (esc.length + 1));
      const pos = Math.max(0, Math.min(out.length, base + Math.floor(Math.random() * 3) - 1));
      out.splice(pos, 0, v);
    });
    return out;
  }

  function reset() {
    buffer = []; filling = null;
    boost = boostNext; boostNext = false;
    analyze();
  }

  function trigger() {
    boostNext = true;
    const top = state && state.top.length ? state.top.join(", ") : "";
    rebuild(false);
    toast(top ? `Seni “${top}” dışına çıkarıyorum. Kaçışlar etiketli.` : "Seni farklı yerlere götürüyorum. Kaçışlar etiketli.");
  }

  function status() {
    if (!ctx) return "Raflar dizilince hesaplanır.";
    const s = analyze();
    if (s.samples < 20 && !s.top.length) return "Henüz yeterli veri yok. Birkaç raf gezdikçe nişini ölçmeye başlayacağım.";
    const niche = s.top.length ? s.top.join(" · ") : "belirgin bir konu yok";
    const narrow = s.narrow > 0.65 ? "dar" : s.narrow > 0.45 ? "orta" : "geniş";
    const tired = s.samples >= 20 ? `, açma oranın %${Math.round(s.rate * 100)}` : "";
    return `Şu an en çok: ${niche}. Çeşitlilik ${narrow} (%${Math.round(s.narrow * 100)} aynı konuda)${tired}. ` +
      (s.stuck ? "Sıkışmış görünüyorsun, kaçışlar artırıldı. " : "") +
      `Kaçış payı: %${Math.round(s.share * 100)}.`;
  }

  window.Escape = { mix, reset, onImpression, onOpen, trigger, status, _state: () => state, _buffer: () => buffer };
})();
