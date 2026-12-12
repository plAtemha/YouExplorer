// YouExplorer — Gruplar: abone olduğun kanalları gruplara ayır, bir gruba girince sadece onların videolarını gör
(() => {
  const groupsView = $("groupsView"), discoverView = $("discoverView");
  const trayEl = $("tray"), gridEl = $("groupGrid");
  const homeEl = $("groupsHome"), detailEl = $("groupDetail");
  const gdShelves = $("gdShelves");
  const PAGE = 60;

  let subs = [];            // [{id,title,handle,avatar}]
  let groups = [];          // [{id,name,channels:[id]}]
  let picked = null;        // dokunarak seçilen kanal (telefon için)
  let current = null;       // açık grup
  let gdVideos = [], gdShown = PAGE, gdSort = "new", gdOnly = null, gdSeed = 1, gdGen = 0;
  let watchedSet = new Set();
  let loadedOnce = false;

  /* ---------------- Veri ---------------- */
  const saveGroups = () => local.set("groups", groups);
  const chById = (id) => subs.find((c) => c.id === id);
  const uid = () => "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // "3 gün önce", "2 weeks ago" gibi metinleri yaklaşık saniyeye çevirir (sıralama için)
  const UNITS = [
    [/saniye|second/, 1], [/dakika|minute/, 60], [/saat|hour/, 3600], [/gün|day/, 86400],
    [/hafta|week/, 604800], [/ay\b|month/, 2592000], [/yıl|year/, 31536000]
  ];
  function parseAge(text) {
    const t = (text || "").toLocaleLowerCase("tr");
    const m = t.match(/(\d+)\s*([^\d\s•]+)/g);
    if (!m) return Infinity;
    for (const part of m) {
      const n = parseInt(part, 10);
      for (const [re, sec] of UNITS) if (re.test(part)) return n * sec;
    }
    return Infinity;
  }

  async function getWatched() {
    if (ctx && ctx.watched) return ctx.watched;
    const hist = (await local.get("histCache", null)) || { items: [] };
    const seen = await local.get("seen", []);
    return new Set([...(hist.items || []).map((v) => v.id), ...seen]);
  }

  async function channelVideos(ch, force) {
    const cache = (await local.get("chVideos", {})) || {};
    const c = cache[ch.id];
    if (!force && c && Date.now() - c.ts < 60 * 60 * 1000) return c.items;
    let items = [];
    try {
      items = parseVideos(await ytData(`/channel/${encodeURIComponent(ch.id)}/videos`))
        .filter((v) => !v.isShort && (!v.channelId || v.channelId === ch.id))
        .map((v, i) => {
          // kanal sayfasında kanal adı yazmaz; ilk satır görüntülenme olabilir
          let meta = v.meta;
          if (v.channel && v.channel !== ch.title && /görüntüleme|izlenme|views?/i.test(v.channel)) meta = [v.channel, v.meta].filter(Boolean).join(" • ");
          return { ...v, channel: ch.title, channelId: ch.id, handle: v.handle || ch.handle, meta, rank: i, age: parseAge(meta) };
        });
    } catch (e) { items = []; }
    const fresh = (await local.get("chVideos", {})) || {};
    fresh[ch.id] = { ts: Date.now(), items };
    // önbellek çok büyümesin
    const keys = Object.keys(fresh);
    if (keys.length > 120) keys.sort((a, b) => fresh[a].ts - fresh[b].ts).slice(0, keys.length - 120).forEach((k) => delete fresh[k]);
    await local.set("chVideos", fresh);
    return items;
  }

  /* ---------------- Profil resmi ---------------- */
  function avatarEl(ch, size, opts = {}) {
    const a = el("div", "av" + (opts.small ? " av-sm" : ""));
    a.style.setProperty("--av", size + "px");
    a.title = ch.title;
    const letter = el("span", "av-letter", (ch.title || "?").trim().charAt(0).toLocaleUpperCase("tr"));
    a.appendChild(letter);
    if (ch.avatar) {
      const img = el("img");
      img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
      img.src = ch.avatar;
      img.addEventListener("error", () => img.remove());
      a.appendChild(img);
    }
    return a;
  }

  /* ---------------- Sürükle bırak ---------------- */
  let dragData = null;
  function makeDraggable(node, chId, fromGroup) {
    node.draggable = true;
    node.addEventListener("dragstart", (e) => {
      dragData = { id: chId, from: fromGroup || null };
      e.dataTransfer.effectAllowed = "copyMove";
      try { e.dataTransfer.setData("text/plain", JSON.stringify(dragData)); } catch (_) {}
      node.classList.add("dragging");
      document.body.classList.add("is-dragging");
    });
    node.addEventListener("dragend", () => {
      node.classList.remove("dragging");
      document.body.classList.remove("is-dragging");
      document.querySelectorAll(".drop-over").forEach((n) => n.classList.remove("drop-over"));
      dragData = null;
    });
  }
  function readDrag(e) {
    if (dragData) return dragData;
    try { return JSON.parse(e.dataTransfer.getData("text/plain")); } catch (_) { return null; }
  }
  function makeDropZone(node, onDrop) {
    node.addEventListener("dragover", (e) => { e.preventDefault(); node.classList.add("drop-over"); });
    node.addEventListener("dragleave", (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove("drop-over"); });
    node.addEventListener("drop", (e) => {
      e.preventDefault();
      node.classList.remove("drop-over");
      const d = readDrag(e);
      if (d && d.id) onDrop(d);
    });
  }

  function addToGroup(groupId, chId, fromGroup) {
    const g = groups.find((x) => x.id === groupId);
    if (!g) return;
    const ch = chById(chId);
    let changed = false;
    if (!g.channels.includes(chId)) { g.channels.push(chId); changed = true; }
    if (fromGroup && fromGroup !== groupId) {
      const src = groups.find((x) => x.id === fromGroup);
      if (src) { src.channels = src.channels.filter((x) => x !== chId); changed = true; }
    }
    if (!changed) { toast(`“${ch ? ch.title : "Kanal"}” zaten “${g.name}” grubunda.`); return; }
    saveGroups();
    renderTray();
    renderGroups();
    if (current && (current.id === groupId || current.id === fromGroup)) refreshDetail();
    toast(fromGroup && fromGroup !== groupId
      ? `“${ch ? ch.title : "Kanal"}” → “${g.name}” grubuna taşındı.`
      : `“${ch ? ch.title : "Kanal"}” → “${g.name}” grubuna eklendi.`);
  }

  function removeFromGroup(groupId, chId) {
    const g = groups.find((x) => x.id === groupId);
    if (!g) return;
    const idx = g.channels.indexOf(chId);
    if (idx < 0) return;
    g.channels.splice(idx, 1);
    saveGroups();
    renderTray(); renderGroups();
    if (current && current.id === groupId) refreshDetail();
    const ch = chById(chId);
    toast(`“${ch ? ch.title : "Kanal"}” gruptan çıkarıldı.`, () => {
      g.channels.splice(Math.min(idx, g.channels.length), 0, chId);
      saveGroups(); renderTray(); renderGroups();
      if (current && current.id === groupId) refreshDetail();
    });
  }

  /* ---------------- Üstteki kanal şeridi ---------------- */
  function setPicked(id) {
    picked = picked === id ? null : id;
    const ch = picked && chById(picked);
    $("trayHint").textContent = ch
      ? `“${ch.title}” seçildi — eklemek istediğin gruba dokun`
      : "Profil resimlerini aşağıdaki gruplara sürükle";
    document.body.classList.toggle("has-picked", !!picked);
    trayEl.querySelectorAll(".tray-item").forEach((n) => n.classList.toggle("picked", n.dataset.id === picked));
  }

  function renderTray() {
    const q = norm($("traySearch").value);
    trayEl.replaceChildren();
    if (!subs.length) {
      trayEl.appendChild(el("div", "tray-empty", loggedIn === false
        ? "Abonelikleri görmek için bu tarayıcıda YouTube'a giriş yap."
        : "Abonelikler yükleniyor…"));
      return;
    }
    const inGroups = new Set(groups.flatMap((g) => g.channels));
    const list = subs.filter((c) => !q || norm(c.title).includes(q) || norm(c.handle).includes(q));
    if (!list.length) { trayEl.appendChild(el("div", "tray-empty", "Bu adla bir abonelik yok.")); return; }
    list.forEach((ch) => {
      const item = el("button", "tray-item" + (inGroups.has(ch.id) ? " grouped" : "") + (picked === ch.id ? " picked" : ""));
      item.type = "button";
      item.dataset.id = ch.id;
      item.setAttribute("aria-label", ch.title + (inGroups.has(ch.id) ? " (bir grupta)" : ""));
      item.appendChild(avatarEl(ch, 58));
      item.appendChild(el("span", "tray-name", ch.title));
      makeDraggable(item, ch.id, null);
      item.addEventListener("click", () => setPicked(ch.id));
      trayEl.appendChild(item);
    });
  }

  // Gruptan şeride geri sürüklenirse gruptan çıkar
  makeDropZone($("trayWrap"), (d) => { if (d.from) removeFromGroup(d.from, d.id); });
  $("traySearch").addEventListener("input", renderTray);

  /* ---------------- Grup kartları ---------------- */
  function renderGroups() {
    gridEl.replaceChildren();
    if (!groups.length) {
      const empty = el("div", "groups-empty");
      empty.append(el("div", "ge-title", "Henüz grup yok"),
        el("p", null, "Sağ üstteki “＋ Yeni grup” ile bir grup oluştur, sonra yukarıdaki kanalları içine sürükle. Örneğin Teknoloji, Müzik, Belgesel…"));
      gridEl.appendChild(empty);
      return;
    }
    groups.forEach((g) => {
      const card = el("div", "gcard");
      card.dataset.id = g.id;
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `${g.name} grubunu aç, ${g.channels.length} kanal`);

      const head = el("div", "gc-head");
      head.append(el("span", "gc-name", g.name), el("span", "gc-count", g.channels.length + " kanal"));
      const tools = el("span", "gc-tools");
      const ren = el("button", "gc-tool", "✎"); ren.title = "Adını değiştir"; ren.setAttribute("aria-label", "Adını değiştir");
      ren.addEventListener("click", (e) => { e.stopPropagation(); openModal("rename", g); });
      const del = el("button", "gc-tool", "✕"); del.title = "Grubu sil"; del.setAttribute("aria-label", "Grubu sil");
      del.addEventListener("click", (e) => { e.stopPropagation(); deleteGroup(g); });
      tools.append(ren, del);
      head.appendChild(tools);
      card.appendChild(head);

      const mem = el("div", "gc-members");
      if (!g.channels.length) mem.appendChild(el("div", "gc-drop", "Kanalları buraya sürükle"));
      g.channels.forEach((id) => {
        const ch = chById(id) || { id, title: "Bilinmeyen kanal" };
        const wrap = el("div", "gc-av");
        wrap.appendChild(avatarEl(ch, 42, { small: true }));
        const x = el("button", "gc-x", "×");
        x.title = "Gruptan çıkar"; x.setAttribute("aria-label", ch.title + " kanalını gruptan çıkar");
        x.addEventListener("click", (e) => { e.stopPropagation(); removeFromGroup(g.id, id); });
        wrap.appendChild(x);
        makeDraggable(wrap, id, g.id);
        mem.appendChild(wrap);
      });
      card.appendChild(mem);

      const open = el("div", "gc-open", "▶ Videoları aç");
      card.appendChild(open);

      makeDropZone(card, (d) => addToGroup(g.id, d.id, d.from));
      card.addEventListener("click", () => {
        if (picked) { addToGroup(g.id, picked, null); setPicked(picked); return; }
        openGroup(g.id);
      });
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === card) openGroup(g.id); });
      gridEl.appendChild(card);
    });
  }

  function deleteGroup(g) {
    const idx = groups.indexOf(g);
    groups.splice(idx, 1);
    saveGroups(); renderGroups(); renderTray();
    toast(`“${g.name}” grubu silindi.`, () => {
      groups.splice(Math.min(idx, groups.length), 0, g);
      saveGroups(); renderGroups(); renderTray();
    });
  }

  /* ---------------- Yeni grup / yeniden adlandır penceresi ---------------- */
  let modalMode = null, modalGroup = null;
  function openModal(mode, g) {
    modalMode = mode; modalGroup = g || null;
    $("gmTitle").textContent = mode === "rename" ? "Grubun adını değiştir" : "Yeni grup";
    $("gmOk").textContent = mode === "rename" ? "Kaydet" : "Oluştur";
    $("gmName").value = g ? g.name : "";
    $("groupModal").hidden = false;
    setTimeout(() => $("gmName").focus(), 30);
  }
  function closeModal() { $("groupModal").hidden = true; }
  function submitModal() {
    const name = $("gmName").value.trim().slice(0, 40);
    if (!name) { $("gmName").focus(); $("gmName").classList.add("shake"); setTimeout(() => $("gmName").classList.remove("shake"), 400); return; }
    if (modalMode === "rename" && modalGroup) {
      modalGroup.name = name;
      if (current && current.id === modalGroup.id) $("gdTitle").textContent = name;
    } else {
      groups.push({ id: uid(), name, channels: [] });
      toast(`“${name}” grubu oluşturuldu. Şimdi yukarıdan kanalları sürükle.`);
    }
    saveGroups(); renderGroups(); closeModal();
  }
  $("newGroup").addEventListener("click", () => openModal("new"));
  $("gmOk").addEventListener("click", submitModal);
  $("gmCancel").addEventListener("click", closeModal);
  $("gmName").addEventListener("keydown", (e) => { if (e.key === "Enter") submitModal(); if (e.key === "Escape") closeModal(); });
  $("groupModal").addEventListener("click", (e) => { if (e.target === $("groupModal")) closeModal(); });

  /* ---------------- Grubun videoları ---------------- */
  function seededShuffle(arr, seed) {
    const r = rng(seed), a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function visibleVideos() {
    let list = gdVideos;
    if (gdOnly) list = list.filter((v) => v.channelId === gdOnly);
    if ($("gdHideWatched").checked) list = list.filter((v) => !watchedSet.has(v.id));
    if (gdSort === "new") list = list.slice().sort((a, b) => (a.age - b.age) || (a.rank - b.rank));
    else list = seededShuffle(list, gdSeed);
    return list;
  }

  function renderDetail() {
    const list = visibleVideos();
    layoutInto(gdShelves, list.slice(0, gdShown), { group: true, watched: watchedSet });
    const f = $("gdFooter");
    f.replaceChildren();
    if (current && !current.channels.length) {
      f.appendChild(el("div", null, "Bu grupta henüz kanal yok. Yukarıdan profil resimlerini buraya sürükle."));
    } else if (!list.length && gdVideos.length) {
      f.appendChild(el("div", null, "Bu filtreyle gösterilecek video kalmadı."));
    } else if (list.length > gdShown) {
      f.appendChild(el("div", null, `${gdShown} / ${list.length} video`));
    } else if (list.length) {
      f.appendChild(el("div", null, `${list.length} video · kanal başına en yeni ~30 video`));
    }
  }

  function renderMembers() {
    const box = $("gdMembers");
    box.replaceChildren();
    if (!current) return;
    const all = el("button", "chip" + (gdOnly ? "" : " on"), "Hepsi");
    all.addEventListener("click", () => { gdOnly = null; gdShown = PAGE; renderMembers(); renderDetail(); });
    box.appendChild(all);
    current.channels.forEach((id) => {
      const ch = chById(id) || { id, title: "Kanal" };
      const chip = el("button", "chip ch-chip" + (gdOnly === id ? " on" : ""));
      chip.appendChild(avatarEl(ch, 24, { small: true }));
      chip.appendChild(el("span", null, ch.title));
      chip.title = "Sadece bu kanalı göster";
      chip.addEventListener("click", () => { gdOnly = gdOnly === id ? null : id; gdShown = PAGE; renderMembers(); renderDetail(); });
      box.appendChild(chip);
    });
  }

  async function loadGroupVideos(force) {
    const gen = ++gdGen;
    gdVideos = [];
    gdShelves.replaceChildren();
    if (!current || !current.channels.length) { renderDetail(); return; }
    showGhosts(2, gdShelves);
    const f = $("gdFooter");
    f.replaceChildren(el("span", "pix-prompt", "> "), document.createTextNode("Kanalların videoları rafa diziliyor"), el("span", "cursor", "▌"));
    watchedSet = await getWatched();
    const chans = current.channels.map((id) => chById(id) || { id, title: "Kanal", handle: "" });
    let i = 0;
    const worker = async () => {
      while (i < chans.length) {
        const ch = chans[i++];
        const items = await channelVideos(ch, force);
        if (gen !== gdGen) return;
        const have = new Set(gdVideos.map((v) => v.id));
        gdVideos.push(...items.filter((v) => !have.has(v.id)));
        renderDetail();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (gen !== gdGen) return;
    gdShelves.querySelectorAll(".ghostrow").forEach((n) => n.remove());
    renderDetail();
    if (!gdVideos.length) {
      $("gdFooter").replaceChildren(el("div", null, "Bu kanallardan video okunamadı. ↻ Yeniden diz ile tekrar dene."));
    }
  }

  function refreshDetail() {
    if (!current) return;
    renderMembers();
    loadGroupVideos(false);
  }

  function openGroup(id) {
    current = groups.find((g) => g.id === id);
    if (!current) return;
    gdOnly = null; gdShown = PAGE; gdSeed = (Date.now() % 100000) + 1;
    $("gdTitle").textContent = current.name;
    homeEl.hidden = true;
    detailEl.hidden = false;
    window.scrollTo({ top: 0 });
    renderMembers();
    loadGroupVideos(false);
  }

  function closeGroup() {
    gdGen++;
    current = null;
    detailEl.hidden = true;
    homeEl.hidden = false;
    gdShelves.replaceChildren();
    renderGroups();
  }

  $("gdBack").addEventListener("click", closeGroup);
  makeDropZone($("gdMembers"), (d) => { if (current) addToGroup(current.id, d.id, d.from); });
  document.querySelectorAll("#groupDetail .seg button").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.sort === "mix" && gdSort === "mix") gdSeed++; // tekrar basınca yeniden karıştır
    gdSort = b.dataset.sort;
    document.querySelectorAll("#groupDetail .seg button").forEach((x) => x.classList.toggle("on", x === b));
    b.textContent = b.dataset.sort === "mix" ? "Karışık ↻" : "En yeni";
    document.querySelectorAll("#groupDetail .seg button").forEach((x) => { if (x !== b) x.textContent = x.dataset.sort === "mix" ? "Karışık" : "En yeni"; });
    gdShown = PAGE;
    renderDetail();
  }));
  $("gdHideWatched").addEventListener("change", async () => {
    await local.set("gdHideWatched", $("gdHideWatched").checked);
    gdShown = PAGE; renderDetail();
  });

  new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting || !current || detailEl.hidden) return;
    if (visibleVideos().length > gdShown) { gdShown += PAGE; renderDetail(); }
  }, { rootMargin: "800px 0px" }).observe($("gdSentinel"));

  /* ---------------- Sekmeler ---------------- */
  function setTopbarVar() {
    const h = document.querySelector(".topbar").offsetHeight;
    document.documentElement.style.setProperty("--topbar-h", h + "px");
  }

  async function loadGroupsData(force) {
    groups = await local.get("groups", []);
    $("gdHideWatched").checked = await local.get("gdHideWatched", false);
    renderGroups();
    renderTray();
    try {
      const s = await getSubs(force);
      subs = (s.channels || []).slice().sort((a, b) => a.title.localeCompare(b.title, "tr"));
    } catch (e) { subs = []; }
    loadedOnce = true;
    renderTray();
    renderGroups();
  }

  async function showView(view) {
    const groupsOn = view === "groups";
    document.querySelectorAll(".tab").forEach((t) => {
      const on = t.dataset.view === view;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    discoverView.hidden = groupsOn;
    $("escapeBtn").hidden = groupsOn;
    groupsView.hidden = !groupsOn;
    $("footer").hidden = groupsOn;
    hidePeek();
    setTopbarVar();
    await local.set("lastView", view);
    if (groupsOn) {
      if (!loadedOnce) await loadGroupsData(false);
      else if (current) renderDetail();
    } else {
      layout();
    }
    window.scrollTo({ top: 0 });
  }

  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));

  window.groupsActive = () => !groupsView.hidden;
  window.groupsRefresh = async () => {
    await local.set("chVideos", {});
    await loadGroupsData(true);
    if (current) {
      current = groups.find((g) => g.id === current.id) || null;
      if (current) { renderMembers(); loadGroupVideos(true); } else closeGroup();
    }
    toast("Abonelikler ve videolar yenilendi.");
  };
  window.onGroupsResize = () => { setTopbarVar(); if (!groupsView.hidden && current) renderDetail(); };
  window.onGroupsSettings = () => { if (!groupsView.hidden && current) { gdShelves.replaceChildren(); renderDetail(); } };

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!$("groupModal").hidden) closeModal(); else if (picked) setPicked(picked); }
  });

  setTopbarVar();
  local.get("lastView", "discover").then((v) => { if (v === "groups") showView("groups"); });
})();
