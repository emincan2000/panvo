# Panvo

[English](README.md) | Türkçe

Görsellerinizden, metinlerinizden ve seslerinizden tarayıcıda etkileşimli çizgi roman hazırlayın. Panvo tek bir HTML dosyasıdır: kurulum, hesap ya da internet bağlantısı istemez. Bitirdiğiniz çizgi romanı herkesin açabileceği tek bir HTML dosyası olarak paylaşırsınız.

**[Panvo v0.3.0'ı indir](https://github.com/emincan2000/panvo/releases/download/v0.3.0/Panvo-v0.3.0.html)** (tek HTML dosyası, yaklaşık 520 KB, internetsiz çalışır) · [Tüm sürümler](https://github.com/emincan2000/panvo/releases)

Arayüz İngilizce açılır. Sağ üstteki dil menüsünden Türkçeyi seçin; seçim o tarayıcıda hatırlanır ve okuma kopyaları da aynı dille çıkar. Aşağıda düğme adları Türkçe arayüzdeki gibidir.

![Panvo düzenleyicisinde kare seçme, metni düzenleme, yakınlaştırmayı artırma ve sayfayı önizleme](docs/panvo-demo.gif)

## Neler yapılabilir

- Kareleri 3 sütun ve 2 satırlık ızgaraya dizin; her kareye görsel, metin ve isterseniz ses ekleyin.
- Metin türünü seçin: anlatım, konuşma, düşünce ya da efekt.
- Her karenin ne kadar yakınlaşacağını ve açılışının ne kadar süreceğini ayarlayın, sayfayı okurun göreceği gibi önizleyin.
- Düzenlemeye devam etmek için proje dosyasını kaydedin, paylaşmak için tek başına açılan okuma kopyası alın.
- Depodaki MCP sunucusuyla projeyi bir yapay zekâ asistanına hazırlatın.

Her şey cihazınızda kalır. Panvo hiçbir dosyayı bir sunucuya göndermez.

## İlk çizgi roman

1. `Panvo-v0.3.0.html` dosyasını indirip açın. Bilgisayarda çift tıklamanız yeter; telefonda dosya yöneticisinden tarayıcıyla açabilirsiniz. Güncel Chrome, Edge, Firefox ve Safari desteklenir.
2. Düzenleyici üç karelik bir örnek projeyle açılır. Düzenlemek için bir kareye tıklayın ya da boş bir projeyle başlamak için **Yeni** düğmesine basın.
3. **Kare ekle** yeni kare ekler. Her kare 1 ile 3 sütun, 1 ile 2 satır yer kaplar; sayfa dolunca sıradaki kare yeni sayfaya geçer.
4. **Görsel seç** ile PNG, JPEG, WebP, GIF, AVIF ya da BMP ekleyin. Görsel dosyasını sayfadaki kareye sürükleyip bırakabilirsiniz.
5. Metin türünü seçin ve kare metnini yazın.
6. **Ses seç** ile kendi kaydınızı ekleyin (MP3, WAV, OGG, AAC, M4A, WebM ya da FLAC). Sesi olan kare, ses bitene kadar ekranda kalır.
7. Yakınlaştırma ve animasyon süresi sürgülerini ayarlayın, sonra **Önizle** düğmesine basın. Dokunmak, Enter, boşluk ya da sağ ok sonraki kareye geçer; Esc durdurur.
8. Kaldığınız yerden sürdürmek için **Projeyi kaydet**, paylaşmak için **Okuyucuya gönder** düğmesini kullanın.

## İki dosya: proje ve okuma kopyası

| | Proje dosyası | Okuma kopyası |
|---|---|---|
| Nasıl alınır | Projeyi kaydet | Okuyucuya gönder |
| Dosya | `ad.cizgiroman.json` | `ad.html` |
| Ne işe yarar | Düzenlemeyi sürdürmek: **Aç** ile yeniden açılır | Paylaşmak ve okutmak: düzenleyici gerekmeden her tarayıcıda açılır |
| İçinde ne var | Kareler, metinler, ayarlar, gömülü görsel ve sesler | Çizgi roman ve oynatıcı, tek sayfada |
| Düzenlenir mi | Evet | Hayır |

Asıl dosyanız proje dosyasıdır; okura okuma kopyasını gönderin. Proje biçimi ve `.cizgiroman.json` uzantısı önceki sürümlerle aynıdır, eski projeler eskisi gibi açılır.

## Yapay zekâ asistanıyla hazırlamak (MCP)

`mcp/server.mjs`, yerel bir [Model Context Protocol](https://modelcontextprotocol.io) sunucusudur. Claude Desktop, Claude Code ya da Cursor gibi bir MCP istemcisinin kendi görsel ve seslerinizle Panvo projesi oluşturup düzenlemesini sağlar. Düzenleyici buna bağlı değildir; sunucu ayrıca ve isteğe bağlı kurulur.

Neler yapar:

| Araç | İşi |
|---|---|
| `create_project` | Yeni proje oluşturur, isterseniz ilk kareleriyle. Var olan dosyanın üzerine yazmaz. |
| `get_project` | Başlığı, sayfa düzenini ve kareleri özetler. Görsel ve seslerin içeriği değil, adı, türü ve boyutu gelir. |
| `add_panel` | İstenen sıraya ya da sona kare ekler. |
| `update_panel` | Yalnız verilen alanları değiştirir. Boş `image` ya da `audio` o medyayı kaldırır. |
| `remove_panel` | Kareyi siler. Son kare silinmez. |

Kare alanları düzenleyicidekilerle aynıdır: `text`, `kind` (`cap` anlatım, `say` konuşma, `think` düşünce, `fx` efekt), `width` 1 ile 3, `height` 1 ile 2, `zoom` 0 ile 100, `duration` 0 ile 60000 ms; `image` ve `audio` çalışma klasöründeki dosya yollarıdır. Önceden kaydedilmiş sürüm 1 projeleri doğrudan açılıp düzenlenir; dokunulmayan kareler ve medyalar olduğu gibi kalır.

### Kurulum

Node.js 22.2 veya üstü gerekir. Depoyu klonlayın (ya da bir sürümün kaynak arşivini indirip açın) ve bağımlılıkları bir kez kurun:

```sh
git clone https://github.com/emincan2000/panvo.git
cd panvo
npm ci
```

Bir çalışma klasörü açın, görsel ve seslerinizi içine koyun; örneğin `cizgi-romanlar/medya/kapi.png` ve `cizgi-romanlar/medya/gicirti.wav`. Sonra sunucuyu istemcinin MCP ayarlarına ekleyin. Yolların hepsi mutlak olmalı; Node'un yolunu Linux ve macOS'ta `which node`, Windows'ta `where node` verir.

```json
{
  "mcpServers": {
    "panvo": {
      "command": "/usr/local/bin/node",
      "args": ["/home/ad/panvo/mcp/server.mjs", "/home/ad/cizgi-romanlar"]
    }
  }
}
```

Windows'ta ters bölüler ikilenir: `"C:\\Users\\ad\\panvo\\mcp\\server.mjs"`. Claude Code'da:

```sh
claude mcp add panvo -- /usr/local/bin/node /home/ad/panvo/mcp/server.mjs /home/ad/cizgi-romanlar
```

İstemciyi yeniden başlatın ve örneğin şunu yazın:

> panvo ile "Gece Kapısı" başlıklı gece-kapisi.cizgiroman.json projesini oluştur. İlk kare medya/kapi.png görseliyle iki sütun genişliğinde olsun ve "Kapı gıcırdadı." yazsın. İkinci kare konuşma olsun: "Kim var orada?", sesi medya/gicirti.wav.

Oluşan dosyayı düzenleyicide **Aç** ile açın. Düzenleyicide yaptığınız değişiklikleri sunucuyla sürdürmek isterseniz kaydettiğiniz dosyayı çalışma klasöründekinin yerine koyun.

### Sınırlar ve güvenlik

- Sunucu yalnız ikinci argüman olarak verilen çalışma klasörünün içinde çalışır. Mutlak yollar, `..` ve klasör dışına çıkan sembolik bağlar reddedilir.
- Proje dosyası `.cizgiroman.json` ile bitmeli ve sembolik bağ olmamalıdır. Yeni projenin klasörü önceden var olmalıdır.
- Görsel PNG, JPEG, WebP, GIF, AVIF ya da BMP; ses MP3, WAV, OGG, AAC, M4A, WebM ya da FLAC olmalıdır. İçerik uzantıya uymalı, tek dosya 32 MB'ı geçmemelidir.
- İstemciyle stdio üzerinden konuşur, ağa çıkmaz. Dosya silen, klasör listeleyen ya da rastgele dosya okuyan aracı yoktur.
- Yazım yarıda kalmaz: önce geçici dosyaya yazılıp diske işlenir, sonra tek adımda yerine taşınır. Geçersiz bir istek dosyayı değiştirmez.
- Aynı makinede aynı projeye yazan sunucular projenin yanındaki `.<ad>.cizgiroman.json.lock` kilidiyle sıraya girer. Kilit 10 saniyede boşalmazsa çağrı "tekrar deneyin" hatasıyla döner. Çalışmayan bir sürecin bıraktığı kilit kendiliğinden kalkar; elle silmeniz gerekirse hata iletisi kilit dosyasının adını verir.
- Düzenleyici kilidi kullanmaz. Bu yüzden sunucu yazmadan hemen önce dosyanın okunduğundan beri değişip değişmediğine bakar, değiştiyse yazmaz. Bu denetimle yazım arasındaki çok kısa anda yapılan bir değişiklik yine de kaybolabilir.

## Oynatıcıyı kendi sayfanızda kullanmak

`player/player.js` bir sayfadaki kareleri herhangi bir öğenin içinde oynatır. `player/player.css` ile birlikte kopyalayın; kapsayıcıya bir yükseklik ve `position: relative` verin.

```html
<link rel="stylesheet" href="./player/player.css">
<div id="sahne" style="position: relative; height: 70vh"></div>
<script type="module">
  import { playComicPage } from './player/player.js';

  const sonuc = await playComicPage(document.querySelector('#sahne'), [
    { area: '1 / 1 / 3 / 4', image: './resimler/iskele.png',
      bubbles: [{ kind: 'cap', text: 'Son vapur iskeleden ayrıldı.' }] },
  ]);
</script>
```

- Izgara üç sütun ve iki satırdır; `area` bir CSS Grid konumudur.
- Kare `image`, `pos`, `size`, `overlay` ya da katmanlı CSS arka planı için `bg` alabilir.
- Balonda `text` (düz yazı olarak eklenir), `kind` (`say`, `think`, `cap`, `fx`), yüzde cinsinden `x` ve `y`, isteğe bağlı `tail` (`l`, `r`) bulunur.
- Sayfa kendiliğinden ilerler. Esc ya da isteğe bağlı `signal` sayfayı atlar. Promise `completed` ya da `skipped` ile döner.
- İsteğe bağlı üçüncü argümanda `speak(bubble, signal)` (konuşma bitince `true`, ses yoksa `false`), `stopVoice()`, `onPanel(panel)`, `onExit(result)` ve milisaniye cinsinden `timings` verilebilir. Varsayılan süreler `player.js` dosyasının başındadır.

### Proje dosyası biçimi

Proje `version: 1`, `title` ve `panels` alanlarından oluşan bir JSON nesnesidir. Görsel ve sesler yalnız base64 `data:` adresi olarak kabul edilir; dış bağlantılar reddedilir. Yakınlaştırma 0 ile 100, süre 0 ile 60000 ms arasındadır. Sınır dışı değerler ya da bilinmeyen alanlar açılışta hata verir ve açık proje değişmez.

## Geliştirme

Node.js 22.2 veya üstü gerekir. Düzenleyici ve derleme bağımlılık kullanmaz; `npm ci` sunucu ve testleri için MCP SDK ile zod'u kurar.

```sh
npm ci
npm run build       # dist/Panvo-v0.3.0.html dosyasını üretir
npm test            # proje modeli ve MCP sunucusu testleri
npm run test:e2e    # derlenmiş dosyayı başsız Chromium'da sınar
```

MCP testi sunucuyu resmî MCP istemcisiyle ayrı bir süreç olarak başlatır; medyalı proje oluşturmayı, aynı anda gelen çağrıları, iki sunucunun aynı projeye birlikte yazmasını, yetim ve canlı kilitleri, klasör dışına kaçma denemelerini, hatalı istekleri ve sürüm 1 dosyalarını dener.

Uçtan uca test PATH'teki `chromium` ile ayrı bir profilde ve ağ kapalıyken çalışır (başka tarayıcı için `CHROMIUM=/yol/chrome`). Kendi ürettiği görsel ve sesi seçer, projeyi kaydedip yeniden açar, okuma kopyasını ayrı sekmede okutur, MCP sunucusunun yazdığı bir projeyi açar ve 360 piksel genişlikte taşma arar. `CRM_SHOTS=/klasör` ekran görüntülerini saklar; `CRM_IMAGE` ve `CRM_AUDIO` başka girdi dener.

Canlı geliştirme için depo kökünde `python3 -m http.server 8000 --bind 127.0.0.1` çalıştırıp `http://127.0.0.1:8000/editor/` adresini açın.

| Yol | İçerik |
|---|---|
| `player/` | Kareleri sırayla açan oynatıcı |
| `editor/` | Düzenleyici, proje modeli, okuyucu ve okuma kopyası üreticisi; `editor/samples/` örnek görseller |
| `mcp/server.mjs` | Yerel stdio MCP sunucusu; proje modelini `editor/project.mjs` ile paylaşır |
| `tools/build.mjs` | Her şeyi tek bir çevrimdışı HTML dosyasında toplar |
| `tests/` | Birim ve uçtan uca testler |

## Lisans

Panvo, [zlib/libpng Lisansı (Atıf Şartlı)](LICENSE) (SPDX: `zlib-acknowledgement`) ile lisanslanmıştır, Copyright (c) 2026 emincan2000 (Panvo). Herkes ticari kullanım dahil her amaçla kullanabilir, değiştirebilir ve yeniden dağıtabilir. Şartlar şunlardır:

- Panvo'yu bir üründe kullanırsanız ürünün belgelerinde (örneğin emeği geçenler ya da hakkında sayfasında) şu atıf yer almalıdır: `Portions Copyright (c) 2026 emincan2000 (Panvo)`.
- Özgün yazılımı sizin yazdığınızı iddia etmeyin. Değiştirilmiş sürümler değiştirildiği açıkça belirtilerek dağıtılmalıdır.
- Lisans bildirimi kaynak dağıtımlarından çıkarılamaz.

Lisans kendiliğinden eklenir. İndirilen düzenleyici lisansın tam metnini dosyanın içinde taşır ve atıfı sayfanın altında gösterir. Okuyucuya gönder (İngilizce arayüzde Export for readers) ile üretilen her okuma kopyası Panvo'nun oynatıcı kodunu içerdiği için o da lisansın tam metnini taşır ve atıfı çizgi romanın altında gösterir. MCP ile hazırlanan projeler aynı `.cizgiroman.json` dosyalarıdır; okuma kopyaları düzenleyicide üretilir ve aynı bildirimi alır. Dosyayı paylaşırken bunları kaldırmayın.

Lisansın kapsamı bu depodaki Panvo motorudur: oynatıcı, düzenleyici, okuyucu, okuma kopyası üreticisi, MCP sunucusu, derleme aracı ve testler. Panvo ile yaptığınız çizgi romanlar (görselleriniz, metinleriniz ve sesleriniz) sizindir; Panvo bunlar üzerinde hak iddia etmez. `npm ci` ile kurulan MCP SDK ve zod gibi üçüncü taraf bağımlılıklar kendi lisanslarına tabidir.

Örnek projenin `editor/samples/` altındaki üç görseli (`docs/panvo-demo.gif` ve `docs/panvo.webp` görsellerinde de görünür) emincan2000'in Filth oyunundan alınmıştır. Bu görseller Panvo ile birlikte, onun örnek projesi olarak yukarıdaki lisansla kopyalanabilir, değiştirilebilir ve dağıtılabilir. Bu izin Filth oyununun kendisini, oyunun diğer görsellerini, seslerini, metinlerini ya da adını kapsamaz.
