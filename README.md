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
- **İki tema:** Turuncu piksel/terminal teması (varsayılan) ve klasik ahşap kütüphane teması.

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

YouExplorer **tamamen senin bilgisayarında çalışır.** Sunucusu, hesabı, analitiği ya da takip kodu yoktur.

- **Yalnızca YouTube ile konuşur.** Eklentinin tek site izni `youtube.com`'dur; kapak ve profil resimleri de YouTube'un kendi resim sunucularından gelir. Başka hiçbir siteye (ansiklopediler, istatistik servisleri, reklam ağları…) istek atılmaz.
- **Tüm veriler bu bilgisayarda kalır.** İzleme geçmişinden okunanlar, aramaların, grupların, öneri hafızası ve **ayarların** Chrome'un yerel eklenti depolamasında tutulur. Chrome eşitlemesi (Google hesabı) kullanılmaz; veriler başka cihazlara ya da buluta taşınmaz.
- **YouTube geçmişine iz bırakmaz.** Rafları doldurmak için yaptığı tüm aramalar ve video sayfası istekleri **çerezsiz** gider; YouTube arama/izleme geçmişine eklenmez ve YouTube'daki önerilerini etkilemez. Senin oturumun yalnızca izleme geçmişini, aboneliklerini ve gruplardaki kanal sayfalarını **okumak** için kullanılır.
- Kayıtlı aramaları, "İlgilenmiyorum" listesini ve öneri hafızasını **Ayarlar**'dan silebilirsin. Eklentiyi kaldırdığında tüm veriler de silinir.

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
  - *Rastgele konu:* eklentiyle birlikte gelen 200'ü aşkın konudan biri (Göbeklitepe, Enigma makinesi, ebru sanatı…); dışarıya istek atılmaz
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

Yazılım "olduğu gibi" sunulur, hiçbir garanti verilmez. Kullanımından doğan sorumluluk kullanıcıya aittir. Kullanırken YouTube'un Hizmet Şartları'na uymak kullanıcının sorumluluğundadır.

---

<details>
<summary><b>English</b></summary>

**YouExplorer** is a Chrome extension that arranges videos you haven't seen yet on library-style shelves, based on your watch history and searches. It hides already-watched videos and (optionally) subscribed channels so you actually discover something new, notices when recommendations narrow into a niche and mixes labelled "escape" videos into your shelves to pull you out (adjustable with an *Adventurousness* slider or a *Get me out* toggle; escape searches are sent without cookies, mix a format × topic matrix with a bundled list of random topics and are quality-filtered; with no history it runs in a fully anonymous *Pure Discovery* mode), lets you sort your subscriptions into drag-and-drop groups and browse one group's videos at a time, and it can also clean up the YouTube page itself (hide watched videos, chosen channels, keywords and Shorts).

**Install:** download this repository → open `chrome://extensions` → enable *Developer mode* → *Load unpacked* → select this folder. You must be signed in to youtube.com in the same browser.

**Privacy:** YouExplorer runs entirely on your computer. It only talks to YouTube (no other sites, no server, analytics or tracking), stores everything — including settings — in local extension storage (no Chrome Sync), and sends all of its own searches without cookies so nothing is added to your YouTube history.

**Disclaimer:** YouExplorer is an independent personal project and is not affiliated with, endorsed or sponsored by YouTube or Google. "YouTube" is a trademark of Google LLC.

License: MIT © 2026 Ahmet Alp Altın
</details>
