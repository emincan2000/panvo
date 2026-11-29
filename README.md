# Çizgi Roman Motoru

Tarayıcıda çalışan, kurulum ve internet bağlantısı istemeyen bir çizgi roman düzenleyici ve oynatıcı. Karelere görsel, metin ve ses eklersiniz; motor kareleri sayfaya dizer ve sırayla, yakınlaştırma ve konuşma balonlarıyla oynatır.

## İndirme ve kullanma

[Sürümler](https://github.com/emincan2000/cizgi-roman-motoru/releases) sayfasından `Cizgi-Roman-Motoru-v0.1.html` dosyasını indirin. Dosya tek başına çalışır, yanında başka bir şey gerekmez. Bilgisayarda çift tıklayarak, telefonda dosya yöneticisinden tarayıcıyla açabilirsiniz. Güncel Chrome, Edge, Firefox ve Safari'de çalışması hedeflenir.

Düzenleyici açıldığında basit desenlerle hazırlanmış bir örnek proje gelir. Yeni proje düğmesiyle boş bir sayfaya geçebilirsiniz.

- Kare ekle ile yeni kare açın. Her kare 3 sütun ve 2 satırlık ızgarada 1 ila 3 sütun, 1 ila 2 satır yer kaplar. Sayfa dolunca kare yeni sayfaya geçer.
- Görsel seç ile PNG, JPEG, WebP, GIF, AVIF ya da BMP ekleyin. Dosyayı sayfadaki kareye sürükleyip bırakmak da olur.
- Metin türü olarak anlatım, konuşma, düşünce ya da efekt seçin ve kare metnini yazın.
- Ses seç ile MP3, WAV, OGG, AAC, M4A, WebM ya da FLAC ekleyin. Sesi olan kare, ses bitene kadar ekranda kalır.
- Yakınlaştırma ve animasyon süresi sürgüleri karenin açılış hareketini ayarlar.
- Önizle sayfayı oynatır. Dokunma, Enter, boşluk ya da sağ ok sonraki kareye geçer; Esc durdurur.
- Kaydet düzenlenebilir projeyi `.cizgiroman.json` dosyası olarak indirir. Proje aç ile geri yüklersiniz. Görsel ve sesler dosyanın içine gömülür.
- Okuma kopyası indir, projeyi tek başına açılan bir HTML kitap olarak indirir. Bu dosyayı düzenleyici olmadan okutabilir, paylaşabilirsiniz.

Hiçbir dosya bir sunucuya gönderilmez. Her şey tarayıcınızda kalır.

## Geliştirme

Node.js 22.2 veya üstü gerekir. Bağımlılık yoktur, `npm install` gerekmez.

```sh
npm run build       # dist/Cizgi-Roman-Motoru-v0.1.html dosyasını üretir
npm test            # proje modeli birim testleri
npm run test:e2e    # derlenmiş dosyayla uçtan uca test
```

Uçtan uca test, PATH üzerindeki `chromium` ile ayrı bir profilde ve ağ kapalıyken çalışır. Başka bir tarayıcı için `CHROMIUM=/yol/chrome` verin. Test kendi PNG ve WAV dosyalarını üretir; editörde görsel ve ses seçer, projeyi kaydedip yeniden açar, okuma kopyasını ayrı sekmede okutur ve 360 piksel genişlikte taşma arar. Ekran görüntülerini saklamak için `CRM_SHOTS=/klasör`, başka girdi denemek için `CRM_IMAGE` ve `CRM_AUDIO` kullanılabilir.

Dosyalar:

- `player/`: kareleri bir HTML öğesinde sırayla açan oynatıcı.
- `editor/`: düzenleyici, proje modeli, okuyucu ve okuma kopyası üreticisi.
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

Bu depo için bir açık kaynak lisansı verilmemiştir. Tüm hakları saklıdır.
