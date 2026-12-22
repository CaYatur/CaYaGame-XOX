<p align="center"><img src="game/assets/cover.webp" alt="XOX" width="720"></p>

# XOX · CaYaGame

[English](README.en.md) · Oyuncu tanıtımı: [ABOUT.tr.md](ABOUT.tr.md) · [ABOUT.en.md](ABOUT.en.md)

[game.cayadev.com](https://game.cayadev.com) için yapılmış, beş kipli bir XOX. Bilgisayara karşı dört zorlukta, aynı cihazda iki kişi ya da çevrim içi odada arkadaşınla oynanır. Türkçe ve İngilizce. Hiçbir bağımlılığı yok: düz HTML, CSS ve JavaScript modülleri.

## Kipler

| Kip | Tahta | Kazanmak için |
| --- | --- | --- |
| Klasik | 3×3 | üçü yan yana |
| Kaybolan | 3×3 | üçü yan yana; her oyuncunun en çok üç taşı olur, dördüncüde en eskisi kaybolur |
| Büyük tahta | 7×7 | dördü yan yana |
| Beşli | 13×13 | beşi yan yana |
| Süper XOX | 9 küçük tahta | küçük tahtaları al, büyük tahtada üçü yan yana diz; nereye oynarsan rakip oraya gider |

## Özellikler

- **Bilgisayar rakip, dört düzey (Kolay, Orta, Zor, Usta):** klasikte tam minimax (Usta hiç kaybetmez), kaybolanda alfa-beta araması, büyük tahta ve beşlide dizi puanlaması ile sınırlı arama, Süper XOX'ta Monte Carlo ağaç araması.
- **Çevrim içi:** hızlı eşleşme (aynı kipi seçenlerle), özel oda ve davet bağlantısı, sitenin oda listesi, rövanş, seri skoru, hızlı tepkiler, izleyici, oda sahibinin kip seçmesi. Oyuncu ayrılırsa el kalana geçer.
- **Aynı cihazda iki kişi:** her elde başlayan değişir.
- **Tekrar izleme:** son 12 oyun hamle hamle, oynat/durdur ve kaydırıcıyla.
- **Puan (Elo benzeri), istatistik ve seri:** güçlü rakibi yenmek daha çok puan getirir. İpucu ya da geri alma kullanılan oyun puana sayılmaz.
- **14 başarım ve 3 skor tablosu** (en çok galibiyet, en uzun seri, en yüksek puan).
- **Dört tema:** Gece, Neon, Kâğıt, Gün batımı.
- **Ses efektleri** WebAudio ile anlık üretilir (ses dosyası yok); ses açma/kapama ve düzey ayarı.
- **Erişilebilirlik:** klavye ile tam oynanış (oklar, Enter/Boşluk, klasikte 1-9), ekran okuyucu etiketleri, `prefers-reduced-motion` desteği, dokunmatik ve fare.
- **Bulut kayıt:** cayadev.com hesabıyla girilince profil ve tekrarlar her cihazda.

## Siteye eklemek

1. game.cayadev.com yönetim paneli → **Oyun ekle** → depo adresi: `CaYatur/CaYaGame-XOX`.
2. **Denetle:** `cayagame.json` denetlenir (oyun `game/` klasöründen yayımlanır, `root: "game"`).
3. **İçe aktar**, sonra **Dene** ile taslağı oyna, **Yayımla**.

Oyunun kimliği `xox`, adresi `/tr/g/xox`. Sonraki sürümler için `cayagame.json`'daki `version` artırılır ve oyun sayfasında **GitHub'dan güncelle** denir.

## Yerelde çalıştırmak

```bash
node tools/serve.js        # http://localhost:8080/game/
```

Oyun CaYaGame SDK'sını sırayla şuralardan yüklemeyi dener: sitedeki `/sdk/v1/cayagame.js`, isteğe bağlı yerel kopya `game/vendor/cayagame.js` (depoya girmez), `https://game.cayadev.com/sdk/v1/cayagame.js`. SDK site dışında açılınca kendi tek başına kipine geçer: misafir oyuncu, yerel kayıt ve aynı tarayıcının sekmeleri arasında çalışan deneme odası (oyunu iki sekmede açıp çevrim içi kipi deneyebilirsin). Hiçbiri yüklenemezse oyun kendi küçük çevrim dışı kipine düşer; bunu zorlamak için adrese `?sdk=offline` ekle. Başka dili denemek için `?lang=en`.

## Testler

```bash
npm test                   # Node 22+, bağımlılık yok
npm run validate           # cayagame.json denetimi
```

- Kural motoru, yapay zekâ, çevrim içi maç mantığı, profil/puan/başarım ve `cayagame.json` testleri.
- Tarayıcısız arayüz duman testi: oyun küçük bir sahte DOM'da açılır, menüden oyunlar oynanır, tekrar ve paneller açılır.
- Gerçek SDK ile oda testi: iki SDK örneği tek başına kipte aynı odaya girip bir el ve rövanş oynar. SDK dosyasının yolu `CAYAGAME_SDK` ile verilir ya da depo yanında bir `GameCaYaDev-System` klonu aranır; bulunamazsa bu test atlanır.
- `tools/validate.js` game.cayadev.com'un kendi denetleyicisini (`GAMECAYADEV_DIR` ya da yandaki `GameCaYaDev-System` klonu) içe aktarmadaki gibi çalıştırır; bulamazsa yalnız oyunun kendi denetimlerini yapar.

## Görseller

Simge, kapak, başarım simgeleri ve menüdeki canlı sahne aynı çizim yardımcısıyla (`game/js/iso.js`) üretilir.

## Klasör yapısı

```
cayagame.json          site tanım dosyası
about/                 oyun sayfasındaki uzun açıklama (tr, en)
game/                  yayımlanan oyun
  index.html
  css/base.css         CaYaDev görsel dili (düğme, menü, liste)
  css/style.css        temalar, tahta ve oyun ekranı
  js/engine/rules.js   tüm kiplerin kuralları (saf, DOM'suz)
  js/engine/ai.js      yapay zekâ
  js/net.js            çevrim içi maç (host yetkili)
  js/board.js          tahta çizimi, klavye
  js/scene.js, iso.js  menüdeki canlı sahne
  js/main.js           ekranlar ve oyun akışı
  js/profile.js        istatistik, puan, başarımlar
  js/sdk.js            SDK yükleyici ve çevrim dışı yedek
  js/sound.js, fx.js   ses ve efektler
  locales/             tr.json, en.json
  assets/              simge, kapak, profil resmi, başarım simgeleri, yazı tipi
test/                  node:test testleri
tools/                 yerel sunucu, denetleyici
```

## Çok oyunculu nasıl çalışır

Odada bir oyuncu host'tur. Oyuncular hamlelerini host'a gönderir (`{ t: 'move', idx, round }`), host kural motoruyla denetler ve odanın `match` durumunu yazar; herkes bu durumu çizer. Rövanş iki oyuncunun da isteğiyle başlar, her elde X'i oynayan değişir. Host ayrılırsa SDK host'luğu sıradakine verir; durum odada olduğu için oyun kaldığı yerden sürer. Odaya sonradan giren oyuncu host'tan durumu yeniden ister. Oda kipi sitenin lobisinde seçildiyse o kip, seçilmediyse oda sahibinin seçtiği kip oynanır.

## Lisans

[MIT](LICENSE) · Telif hakkı (c) 2026 Çağan Turgut (CaYaDev).
Geist yazı tipi Vercel'indir ve SIL Open Font License 1.1 ile dağıtılır (`game/assets/fonts/OFL-Geist.txt`).
