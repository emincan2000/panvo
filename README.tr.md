# Panvo

[English](README.md) | Türkçe

Görsel, metin ve sesle etkileşimli çizgi romanlar oluştur. Çevrimdışı düzenle, tek bir HTML dosyası paylaş veya MCP üzerinden bir yapay zekâ asistanıyla proje hazırla.

Panvo tarayıcıda çalışır; kurulum, hesap ya da internet bağlantısı istemez. Karelere görsel, metin ve ses eklersiniz; kareler sayfaya dizilir ve sırayla, yakınlaştırma ve balonlarla oynatılır.

![Panvo düzenleyicisi ve örnek proje](docs/panvo.webp)

## İndirme ve kullanma

[Sürümler](https://github.com/emincan2000/panvo/releases) sayfasından `Panvo-v0.2.1.html` dosyasını indirin. Dosya tek başına çalışır, yanında başka bir şey gerekmez. Bilgisayarda çift tıklayarak, telefonda dosya yöneticisinden tarayıcıyla açabilirsiniz. Güncel Chrome, Edge, Firefox ve Safari'de çalışması hedeflenir.

Düzenleyici açıldığında üç kareden oluşan Masa Kurulmadan adlı örnek proje gelir. Görselleri dosyanın içine gömülüdür, hiçbir karesinde ses yoktur. Yeni düğmesiyle boş bir projeye geçebilirsiniz.

- Kare ekle ile yeni kare açın. Her kare 3 sütun ve 2 satırlık ızgarada 1 ila 3 sütun, 1 ila 2 satır yer kaplar. Sayfa dolunca kare yeni sayfaya geçer.
- Görsel seç ile PNG, JPEG, WebP, GIF, AVIF ya da BMP ekleyin. Dosyayı sayfadaki kareye sürükleyip bırakmak da olur.
- Metin türü olarak anlatım, konuşma, düşünce ya da efekt seçin ve kare metnini yazın.
- Ses seç ile kendi kaydınızı ekleyin: MP3, WAV, OGG, AAC, M4A, WebM ya da FLAC. Sesi olan kare, ses bitene kadar ekranda kalır.
- Yakınlaştırma ve animasyon süresi sürgüleri karenin açılış hareketini ayarlar.
- Önizle sayfayı okuyucunun göreceği gibi oynatır. Dokunma, Enter, boşluk ya da sağ ok sonraki kareye geçer; Esc durdurur.
- Projeyi kaydet düzenlenebilir projeyi `.cizgiroman.json` dosyası olarak indirir, Aç ile geri yüklersiniz. Görsel ve sesler dosyanın içine gömülür.
- Okuyucuya gönder, projeyi tek başına açılan bir HTML okuma kopyası olarak indirir. Bu dosyayı düzenleyici olmadan okutabilir, paylaşabilirsiniz.

Hiçbir dosya bir sunucuya gönderilmez. Her şey tarayıcınızda kalır. Proje dosyası biçimi ve `.cizgiroman.json` uzantısı önceki sürümle aynıdır; eski projeler açılır.

## Yapay zekâ asistanıyla proje hazırlama (MCP)

Depodaki `mcp/server.mjs`, MCP destekleyen bir istemcinin (Claude Desktop, Claude Code, Cursor gibi) Panvo projesi oluşturup düzenlemesini sağlayan yerel bir sunucudur. İstemciyle stdio üzerinden konuşur, ağa çıkmaz. Yalnız sizin belirlediğiniz çalışma klasöründeki `.cizgiroman.json` dosyalarını ve oradaki görsel ve sesleri okur. Ürettiği dosya, editörün Projeyi kaydet düğmesinin yazdığı dosyanın aynısıdır; editörde Aç ile açılır. Tek HTML'lik editör bu sunucuya bağlı değildir, onsuz da çalışır.

MCP sunucusu indirilen HTML dosyasının içinde değildir; Node.js ile ayrıca kurulur. Kurulum bir kez yapılır. Node.js 22.2 veya üstü gerekir. Depoyu klonlayın (ya da sürüm sayfasındaki kaynak arşivini indirip açın), klasörüne girip bağımlılıkları kurun:

```sh
git clone https://github.com/emincan2000/panvo.git
cd panvo
npm ci
```

Sonra çizgi romanlarınız için bir çalışma klasörü açın ve görsellerinizi, seslerinizi bu klasöre ya da alt klasörlerine koyun. Örneğin:

```
cizgi-romanlar/
  medya/kapi.png
  medya/gicirti.wav
```

İstemcinin MCP ayar dosyasına aşağıdaki girdiyi ekleyin. Yolların tamamı mutlak olmalıdır. `command` Node'un kendisidir; yolunu Linux ve macOS'ta `which node`, Windows'ta `where node` verir. İlk argüman depodaki `mcp/server.mjs`, ikincisi çalışma klasörüdür.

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

Windows'ta ters bölüler ikilenir: `"command": "C:\\Program Files\\nodejs\\node.exe"`, `"args": ["C:\\Users\\ad\\panvo\\mcp\\server.mjs", "C:\\Users\\ad\\cizgi-romanlar"]`. Claude Code kullanıyorsanız aynı şeyi şu komutla eklersiniz:

```sh
claude mcp add panvo -- /usr/local/bin/node /home/ad/panvo/mcp/server.mjs /home/ad/cizgi-romanlar
```

İstemciyi yeniden başlatınca şu araçlar görünür:

- `create_project`: yeni proje oluşturur, isterseniz ilk kareleriyle. Var olan dosyanın üzerine yazmaz.
- `get_project`: başlığı, sayfa düzenini ve kareleri özetler. Görsel ve seslerin yalnız adı, türü ve boyutu gelir, dosya içeriği gelmez.
- `add_panel`: istenen sıraya ya da sona kare ekler.
- `update_panel`: bir karenin yalnız verilen alanlarını değiştirir. `image` ya da `audio` için boş metin o medyayı kaldırır.
- `remove_panel`: kareyi siler; son kare silinmez.

Kare alanları editördekilerle aynıdır: `text`, `kind` (`cap` anlatım, `say` konuşma, `think` düşünce, `fx` efekt), `width` 1 ile 3, `height` 1 ile 2, `zoom` 0 ile 100, `duration` 0 ile 60000 ms. `image` ve `audio` çalışma klasörüne göre dosya yoludur. Görsel için PNG, JPEG, WebP, GIF, AVIF ve BMP, ses için MP3, WAV, OGG, AAC, M4A, WebM ve FLAC kabul edilir; dosyanın içeriği uzantısına uymalıdır ve tek dosya 32 MB'ı geçemez.

İstemciye örneğin şöyle yazabilirsiniz:

> panvo ile gece-kapisi.cizgiroman.json adında "Gece Kapısı" başlıklı bir proje oluştur. İlk kare medya/kapi.png görseliyle iki sütun genişliğinde olsun ve "Kapı gıcırdadı." yazsın. İkinci kare bir konuşma olsun: "Kim var orada?", sesi medya/gicirti.wav. Sonra projeyi okuyup sayfa düzenini söyle.

Bitince Panvo editörünü açın, Aç düğmesiyle çalışma klasöründeki `gece-kapisi.cizgiroman.json` dosyasını seçin. Editörde yaptığınız değişiklikleri sunucuyla sürdürmek isterseniz, Projeyi kaydet ile inen dosyayı çalışma klasöründeki dosyanın yerine koyun.

Güvenlik ve dosya kuralları:

- Bütün yollar çalışma klasörüne göre görelidir. Mutlak yollar, `..` ve klasör dışına giden sembolik bağlar reddedilir. Proje dosyası `.cizgiroman.json` ile bitmeli ve sembolik bağ olmamalıdır; yeni projenin klasörü önceden var olmalıdır.
- Her yazım önce geçici bir dosyaya yapılır, diske işlenir ve tek adımda yerine taşınır; yarım kalmış proje dosyası oluşmaz. Geçersiz bir istek dosyayı değiştirmez.
- Aynı projeyi aynı anda birden çok MCP istemcisi ya da sunucu süreci düzenleyebilir. Her yazım okumadan yazmaya kadar projenin yanındaki gizli `.<ad>.cizgiroman.json.lock` kilidi altında yapılır, böylece aynı makinedeki sunucular birbirinin değişikliğini silmez. Başarılı dönen her çağrı diske işlenmiştir; kilit 10 saniyede boşalmazsa çağrı "tekrar deneyin" hatasıyla döner ve dosya değişmez. Sunucu, çalışmayan bir sürecin bıraktığı kilidi kendisi kaldırır; çalışan bir sürecin ya da başka makinenin kilidine dokunmaz. Hata iletisi hangi kilit dosyasının elle silinebileceğini söyler.
- Kilidi editör ve elle dosya kopyalama tanımaz. Bu yüzden sunucu yazmadan hemen önce dosyanın okunduğundan beri değişip değişmediğine bakar; değişmişse yazmaz ve hata döner. Bu son denetim ile yazım arasındaki kısa anda yapılan bir dış değişiklik yine de ezilebilir.
- Yeni proje dosyası yalnız tamamlanmış içeriğiyle ve var olan dosyayı ezmeden görünür. Sunucu yazarken kapansa da boş ya da yarım proje kalmaz.
- Sunucu dosya silme, listeleme ya da genel dosya okuma aracı sunmaz.

Önceden kaydedilmiş sürüm 1 projeleri doğrudan okunup düzenlenebilir; dokunulmayan kareler ve medyalar olduğu gibi kalır.

## Geliştirme

Node.js 22.2 veya üstü gerekir. Editör ve derleme bağımlılık kullanmaz; MCP sunucusu ve testleri için bir kez `npm ci` çalıştırın.

```sh
npm ci              # MCP SDK ve zod, package-lock.json'daki sürümlerle
npm run build       # dist/Panvo-v0.2.1.html dosyasını üretir
npm test            # proje modeli ve MCP sunucusu testleri
npm run test:e2e    # derlenmiş dosyayla uçtan uca test
```

MCP testi, sunucuyu resmî MCP istemcisiyle ayrı bir süreç olarak başlatır ve stdio üzerinden konuşur. Medyalı proje oluşturmayı, düzenlemeyi, aynı anda gelen çağrıları, iki ayrı sunucu sürecinin aynı projeye aynı anda yazmasını, yetim ve çalışan kilitleri, klasör dışına kaçma denemelerini, hatalı istekleri ve eski sürüm 1 dosyalarını dener. Uçtan uca test de sunucunun yazdığı bir projeyi editörde Aç ile açıp aynen kaydedildiğini denetler.

Uçtan uca test, PATH üzerindeki `chromium` ile ayrı bir profilde ve ağ kapalıyken çalışır. Önce örnek projenin üç gömülü görselinin çözüldüğünü ve hiçbir karede ses olmadığını denetler. Başka bir tarayıcı için `CHROMIUM=/yol/chrome` verin. Test kendi PNG ve WAV dosyalarını üretir; editörde görsel ve ses seçer, projeyi kaydedip yeniden açar, okuma kopyasını ayrı sekmede okutur ve 360 piksel genişlikte taşma arar. Ekran görüntülerini saklamak için `CRM_SHOTS=/klasör`, başka girdi denemek için `CRM_IMAGE` ve `CRM_AUDIO` kullanılabilir.

Dosyalar:

- `player/`: kareleri bir HTML öğesinde sırayla açan oynatıcı.
- `editor/`: düzenleyici, proje modeli, okuyucu ve okuma kopyası üreticisi. `editor/samples/` örnek projenin görselleridir; derlemede dosyaya gömülür.
- `mcp/server.mjs`: MCP istemcileri için yerel stdio sunucusu; proje modelini `editor/project.mjs` ile paylaşır.
- `tools/build.mjs`: kaynakları tek bir çevrimdışı HTML dosyasında toplar.
- `tests/`: birim ve uçtan uca testler.

Geliştirirken depo kökünde `python3 -m http.server 8000 --bind 127.0.0.1` çalıştırıp `http://127.0.0.1:8000/editor/` adresini açabilirsiniz.

### Oynatıcıyı başka bir sayfada kullanmak

`player/player.js` ve `player/player.css` dosyalarını birlikte kopyalayın. Kapsayıcıya bir yükseklik ve `position: relative` verin.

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

Izgara üç sütun ve iki satırdır. `area` standart CSS Grid konumudur. Paneller `image`, `pos`, `size`, `overlay` veya katmanlı bir CSS arka planı için `bg` alabilir. Baloncuklarda `text`, `kind` (`say`, `think`, `cap`, `fx`), yüzde cinsinden `x` ve `y`, isteğe bağlı `tail` (`l`, `r`) kullanılır. Metinler düz yazı olarak eklenir.

Sayfa kendiliğinden ilerler. Esc ya da verilen `signal` sayfayı atlar. Promise, sayfa kapandığında `completed` veya `skipped` döndürür. Üçüncü parametrede isteğe bağlı `speak(bubble, signal)` konuşma bittiğinde `true`, ses yoksa `false` döndürür; `stopVoice()`, `onPanel(panel)`, `onExit(result)` ve milisaniye cinsinden `timings` de verilebilir. Varsayılan süreler `player.js` dosyasının başındadır.

### Proje dosyası

Proje `version: 1`, `title` ve `panels` alanlarından oluşan bir JSON nesnesidir. Görsel ve sesler yalnız base64 `data:` adresi olarak kabul edilir; dış bağlantılar reddedilir. Yakınlaştırma 0 ile 100, süre 0 ile 60000 ms arasında olabilir. Sınır dışındaki değerler ya da bilinmeyen alanlar dosya açılırken hata verir ve açık proje değişmez.

## Lisans

Panvo, [zlib/libpng Lisansı (Atıf Şartlı)](LICENSE) (SPDX: `zlib-acknowledgement`) ile lisanslanmıştır, Copyright (c) 2026 emincan2000 (Panvo). Herkes ticari kullanım dahil her amaçla kullanabilir, değiştirebilir ve yeniden dağıtabilir. Şartlar şunlardır:

- Panvo'yu bir üründe kullanırsanız ürünün belgelerinde (örneğin emeği geçenler ya da hakkında sayfasında) şu atıf yer almalıdır: `Portions Copyright (c) 2026 emincan2000 (Panvo)`.
- Özgün yazılımı sizin yazdığınızı iddia etmeyin. Değiştirilmiş sürümler değiştirildiği açıkça belirtilerek dağıtılmalıdır.
- Lisans bildirimi kaynak dağıtımlarından çıkarılamaz.

Lisans kendiliğinden eklenir. İndirilen düzenleyici lisansın tam metnini dosyanın içinde taşır ve atıfı sayfanın altında gösterir. Okuyucuya gönder ile üretilen her okuma kopyası Panvo'nun oynatıcı kodunu içerdiği için o da lisansın tam metnini taşır ve atıfı çizgi romanın altında gösterir. MCP ile hazırlanan projeler aynı `.cizgiroman.json` dosyalarıdır; okuma kopyaları düzenleyicide üretilir ve aynı bildirimi alır. Dosyayı paylaşırken bunları kaldırmayın.

Lisansın kapsamı bu depodaki Panvo motorudur: oynatıcı, düzenleyici, okuyucu, okuma kopyası üreticisi, MCP sunucusu, derleme aracı ve testler. Panvo ile yaptığınız çizgi romanlar (görselleriniz, metinleriniz ve sesleriniz) sizindir; Panvo bunlar üzerinde hak iddia etmez. `npm ci` ile kurulan MCP SDK ve zod gibi üçüncü taraf bağımlılıklar kendi lisanslarına tabidir.

Örnek projenin `editor/samples/` altındaki üç görseli (`docs/panvo.webp` ekran görüntüsünde de görünür) emincan2000'in Filth oyunundan alınmıştır. Bu görseller Panvo ile birlikte, onun örnek projesi olarak yukarıdaki lisansla kopyalanabilir, değiştirilebilir ve dağıtılabilir. Bu izin Filth oyununun kendisini, oyunun diğer görsellerini, seslerini, metinlerini ya da adını kapsamaz.
