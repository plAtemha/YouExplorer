<p align="center">
  <img src="docs/banner.png" alt="YouExplorer" width="720">
</p>

<p align="center">
  <b>İzlediğin ve arattığın şeylere göre henüz görmediğin videoları kütüphane rafları gibi dizen bir Chrome eklentisi.</b>
</p>

<p align="center">
  <img src="docs/ekran-goruntusu.png" alt="YouExplorer ekran görüntüsü" width="860">
  <br><sub>Ekran görüntüsündeki kapaklar test için kullanılan yer tutuculardır.</sub>
</p>

> **Not:** YouExplorer bağımsız, kişisel bir projedir. YouTube veya Google ile herhangi bir bağlantısı yoktur; onlar tarafından desteklenmez ya da onaylanmaz. "YouTube", Google LLC'nin ticari markasıdır.

---

## Ne yapar?

YouTube'un ana sayfası bir süre sonra hep aynı kanalları, izlediğin videoları ya da ilgilenmediğin içerikleri göstermeye başlayabiliyor. YouExplorer bunun yerine sana **yeni** şeyler gösterir:

- **Kişisel raflar:** İzleme geçmişine ve arattığın şeylere bakarak benzer ve yeni çıkmış videoları bulur, kapaklarıyla birlikte raflara dizer. Aşağı kaydırdıkça yeni raflar gelir.
- **Gerçekten yeni:** İzlediğin videoları ve (istersen) abone olduğun kanalları raflarda göstermez. Hiç izlemediğin kanallar **"yeni kanal"** etiketiyle işaretlenir.
- **Sen karar verirsin:** Her kapakta **İlgilenmiyorum** ve **Kanalı gizle** düğmeleri vardır, ikisi de geri alınabilir.
- **Gruplar:** Abone olduğun kanalları kendi gruplarına ayır (Teknoloji, Müzik, Belgesel…). Üstteki şeritten kanalların yuvarlak profil resimlerini gruplara sürükle; bir gruba girince **sadece o kanalların** videolarını raflarda gör. "En yeni" ya da "Karışık" sıralayabilir, izlediklerini gizleyebilir, tek bir kanala odaklanabilirsin.
- **YouTube'da temizlik:** YouTube sayfasında izlenmiş videoları, istemediğin kanalları, belirli kelimeleri içeren başlıkları ve Shorts'ları gizler.
- **Sekiz tema:** Turuncu piksel/terminal (varsayılan), klasik ahşap kütüphane, Kaşif Haritası, Sinema Afişi, Retro VHS, Minimal Açık, Pastel Keşif ve Yüksek Kontrast. Yazı tipleri eklentinin içinde gelir, hiçbir yazı tipi sunucusuna bağlanılmaz.

## Kurulum

> 📦 **Adım adım, resimli anlatım için: [KURULUM.md](KURULUM.md)**

Eklenti henüz Chrome Web Mağazası'nda değil. Elle kurmak için:

1. Bu depoyu indir: yeşil **Code** düğmesi → **Download ZIP**. Sonra ZIP'i bir klasöre çıkar.
2. Chrome'da adres çubuğuna `chrome://extensions` yaz.
3. Sağ üstten **Geliştirici modu**'nu aç.
4. **Paketlenmemiş öğe yükle**'ye tıkla ve `manifest.json` dosyasının bulunduğu klasörü seç.
5. Araç çubuğundaki YouExplorer simgesine tıkla, uygulama yeni bir sekmede açılır.

Edge, Brave ve diğer Chromium tabanlı tarayıcılarda da aynı şekilde çalışır.

**Gereksinimler**
- Aynı tarayıcıda **youtube.com'a giriş yapmış** olmalısın. Eklenti, ayrı bir giriş istemez, tarayıcıdaki mevcut oturumu kullanır.
- YouTube'da **izleme geçmişi açık** olmalı.
- YouTube geçmiş aramaları dışarıya vermediği için arama tabanlı raflar, eklentiyi kurduktan sonra yaptığın aramalarla dolmaya başlar.

## Gizlilik

- YouExplorer **hiçbir veriyi dışarı göndermez.** Sunucusu, analitik aracı ya da takip kodu yoktur.
- Okuduğu bilgiler (izleme geçmişi, abonelikler, aramalar, ayarlar) yalnızca **senin tarayıcında**, Chrome'un eklenti depolama alanında tutulur.
- Eklentinin izinleri `youtube.com` ve `tr.wikipedia.org`'dur.
- **YouTube geçmişine iz bırakmaz:** Rafları doldurmak için yaptığı tüm aramalar ve video sayfası istekleri **çerezsiz** gider; bu yüzden YouTube arama/izleme geçmişine eklenmez ve YouTube'daki önerilerini etkilemez. Senin oturumun yalnızca izleme geçmişini, aboneliklerini ve gruplardaki kanal sayfalarını **okumak** için kullanılır.
- Vikipedi'den yalnızca rastgele bir makale başlığı alır; Vikipedi'ye hiçbir bilgin gönderilmez.
- Kayıtlı aramaları ve "İlgilenmiyorum" listesini uygulamanın **Ayarlar** bölümünden silebilirsin. Eklentiyi kaldırdığında tüm veriler de silinir.

## Nasıl çalışır?

| Dosya | Görevi |
|---|---|
| `app.html`, `app.css`, `app.js` | Raflı uygulama arayüzü ve öneri mantığı |
| `groups.js` | Abonelik grupları: sürükle-bırak, grup videoları |
| `escape.js` | Kaçış: niş tespiti, kaçış yönleri ve öğrenme |
| `content.js` | YouTube sayfasında çalışır: temizlik yapar, aramaları kaydeder, uygulamanın oturumla veri okumasına aracılık eder |
| `background.js` | Simgeye tıklanınca uygulamayı açar |
| `icons/` | Eklenti simgeleri |

Öneriler şu kaynaklardan derlenir:
1. Son aramaların → o konuda yakın zamanda yüklenen videolar
2. Son izlediğin videolar → YouTube'un o videolar için önerdiği benzer videolar
3. Geçmişinde sık geçen konular → o konularda yeni videolar

Sonra izlediklerin, gizlediklerin, abone olduğun kanallar ve Shorts elenir; aynı kanaldan gelen videoların sayısı sınırlanır.

**Aynı videolar tekrar tekrar gelmesin diye YouExplorer öğrenir:**
- **Gösterim hafızası:** Ekranda gördüğün ama açmadığın videolar sonraki dizmelerde geri plana düşer; 4 kez gösterilip açılmayan bir video bir daha gelmez.
- **Kaynak çeşitliliği:** Her seferinde farklı aramalar, izlenen videolar ve konular seçilir; yakın zamanda kullanılan kaynaklar dinlendirilir. Aynı arama her seferinde farklı sıralamayla sorulur.
- **Keşif:** Raflardaki yeni kanallardan birinin benzerleri sonraki raflara eklenir, böylece öneriler aynı kümede dönüp durmaz.
- **"İlgilenmiyorum" öğrenir:** O kanal ve başlıktaki konular da geri plana düşer; aynı kanaldan 3 video reddedersen o kanal hiç gelmez.
- Tüm bu hafıza yalnızca tarayıcında tutulur ve **Ayarlar → Öneri hafızasını sıfırla** ile silinebilir.

**Arka plandaki matematik** (hepsi tarayıcında hesaplanır):
- *Üstel sönme:* gösterim yorgunluğu 3 günde yarıya iner, `f(t) = f₀ · 2^(−Δt / 3 gün)`. Toplam 4 kez gösterilip açılmayan video bir daha gelmez.
- *Çevrimiçi lojistik regresyon:* `P(aç) = σ(w·x)`; açtığın ve açmadığın videolardan (süre, izlenme, yeni kanal, kaçış…) sana özel ağırlıklar öğrenir. Başlangıç ağırlıkları sabit kurallarla aynıdır, zamanla sana göre kayar.
- *MMR:* raf seçerken `λ·uygunluk − (1−λ)·benzerlik` dengesiyle birbirine çok benzeyen videoları yan yana koymaz; Maceracılık arttıkça çeşitlilik ağırlığı artar.
- *Thompson örneklemesi:* kaçış yöntemleri arasında `θ ~ Beta(açılma+1, gösterim−açılma+1)` ile seçim yapar; işe yarayan yöntemler daha sık, denenmemişler arada denenir.
- *Shannon entropisi:* gösterilenlerin konu dağılımından "nişe sıkıştın mı" ölçülür.
- *Günlük izlenme hızı:* kaçış kalitesinde ham izlenme yerine `log10(izlenme/gün)` kullanılır; yeni yüklenmiş iyi videolar haksızlığa uğramaz.

**Kaçış: nişe sıkışmamak için**

Öneriler zamanla geniş bir alandan dar bir nişe kayabilir (müzik → gitar → fingerstyle → tek bir kanal). YouExplorer bunu arka planda izler ve seni oradan çıkarır:
- **Nişi ölçer:** Son gösterilen ve açtığın videoların başlıklarından (TF-IDF ile) şu anki ilgi merkezini ve en baskın 3 kelimeyi bulur.
- **Sıkışmayı fark eder:** Gösterilenlerin büyük kısmı aynı konudaysa (daralma) **ve** çoğunu açmıyorsan (yorgunluk) kaçış payını otomatik artırır. Bir konuya bilerek gömülüp keyifle izliyorsan karışmaz.
- **Türkçe'yi anlar:** Başlıklardaki ekler hafif bir gövdelemeyle kırpılır ("gitarları", "gitarın" → "gitar"; "imparatorluğu" → "imparatorluk"), böylece aynı konu farklı kelime sanılmaz.
- **Tüm aramalar çerezsizdir:** YouTube'a oturum çerezi gönderilmeden yapılır; sonuçlar hesabına göre kişiselleştirilmez ve YouTube arama geçmişine yazılmaz.
- **Kaçış yönleri** (*Ayarlar → Maceracılık* kaydırıcısına göre):
  - *Yukarı çık, yana kay:* nişin YouTube kategorisinde ama niş kelimeleri olmadan arar (örn. "müzik -gitar -fingerstyle")
  - *Eski ilgiler:* uzun süredir dokunmadığın aramalar ve konular
  - *Uzaklaşma yürüyüşü:* her adımda mevcut nişe **en az** benzeyen öneriye geçerek 2–3 adım yürür
  - *Format × Konu:* "deniz feneri belgeseli", "saat restorasyon", "kâğıt nasıl yapılır" gibi ~1.300 birleşimden biri
  - *Vikipedi:* rastgele bir Türkçe Vikipedi makalesinin başlığını YouTube'da arar (ulaşılamazsa sessizce diğer yönlere geçer)
- **Kalite filtresi:** Kaçış videolarında 5–35 dakikalık videolar öne alınır; 2 dakikadan kısa ve 90 dakikadan uzun videolar elenir, çok az izlenmiş (< 2.000) videolar geri plana itilir.
- **Öğrenir:** Açtığın kaçış yönlerine geri döner, 8 kez gösterilip hiç açılmayan yönleri birkaç gün dinlendirir.
- Kaçış videoları ana raflara **"kaçış"** etiketiyle ve nedeniyle birlikte karışır.
- **↗ Beni çıkar** düğmesi açılıp kapanan bir moddur: açıkken kaçış payı en az %60 olur ve düğme **← Keşfe dön**'e dönüşür; tekrar basınca normal Keşif raflarına dönülür. Mod, uygulamayı kapatıp açsan da açık kalır.
- **Saf Keşif:** Hiç izleme geçmişin ya da araman yoksa, YouTube'a giriş yapmamışsan ya da Maceracılık %100 ise uygulama durmaz; rafların tamamı çerezsiz keşif motorundan ve kalite filtresinden geçen videolarla dolar (etiketi **"keşif"**).
- Ayarlar'da şu anki nişin, çeşitlilik durumu ve kaçış payı açıkça yazar.

## Bilinen sınırlamalar

- YouTube'un resmî API'si izleme geçmişini dışarıya vermediği için eklenti YouTube sayfalarının yapısını okur. YouTube tasarımını değiştirirse bazı özellikler çalışmayabilir.
- Gruplarda kanal başına en yeni ~30 video gösterilir (YouTube kanal sayfasının ilk sayfası).
- Mobil YouTube uygulamasında çalışmaz, yalnızca masaüstü tarayıcıda çalışır.

## Lisans

[MIT](LICENSE) © 2026 Ahmet Alp Altın

`fonts/` klasöründeki yazı tipleri (Sora, Inter, Bebas Neue, Pixelify Sans, IBM Plex Mono, Fraunces, Manrope, Atkinson Hyperlegible) kendi lisanslarıyla (SIL Open Font License 1.1) gelir; lisans metinleri aynı klasörde.

Yazılım "olduğu gibi" sunulur, hiçbir garanti verilmez. Kullanımından doğan sorumluluk kullanıcıya aittir. Kullanırken YouTube'un Hizmet Şartları'na uymak kullanıcının sorumluluğundadır.

---

<details>
<summary><b>English</b></summary>

**YouExplorer** is a Chrome extension that arranges videos you haven't seen yet on library-style shelves, based on your watch history and searches. It hides already-watched videos and (optionally) subscribed channels so you actually discover something new, notices when recommendations narrow into a niche and mixes labelled "escape" videos into your shelves to pull you out (adjustable with an *Adventurousness* slider or a *Get me out* toggle; escape searches are sent without cookies, mix a format × topic matrix with random Wikipedia topics and are quality-filtered; with no history it runs in a fully anonymous *Pure Discovery* mode), lets you sort your subscriptions into drag-and-drop groups and browse one group's videos at a time, and it can also clean up the YouTube page itself (hide watched videos, chosen channels, keywords and Shorts).

**Install:** download this repository → open `chrome://extensions` → enable *Developer mode* → *Load unpacked* → select this folder. You must be signed in to youtube.com in the same browser.

**Privacy:** no data leaves your browser. There is no server, analytics or tracking; everything is stored locally in the extension's storage.

**Disclaimer:** YouExplorer is an independent personal project and is not affiliated with, endorsed or sponsored by YouTube or Google. "YouTube" is a trademark of Google LLC.

License: MIT © 2026 Ahmet Alp Altın
</details>
