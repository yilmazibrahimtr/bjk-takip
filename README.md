# Kafkas Kartalı

Beşiktaş futbol ve basketbol takip uygulaması (kişisel kullanım).

- **Site / uygulama:** https://yilmazibrahimtr.github.io/bjk-takip/
- **Android APK:** [Releases → apk](https://github.com/yilmazibrahimtr/bjk-takip/releases/tag/apk)

## Nasıl çalışır
1. Excel dosyaları Google Drive'da duruyor (`sources.json` içindeki dosya numaraları).
2. GitHub Actions her 30 dakikada bir dosyaları indirir, `scripts/excel.js` ile okur ve `docs/data/*.json` olarak kaydeder (`scripts/update.js`).
3. `API_SPORTS_KEY` gizli ayarı varsa fikstür ve lig maçları API-Sports'tan 6 saatte bir çekilir.
4. Site (`docs/`) GitHub Pages'te yayınlanır; Android uygulaması bu siteyi açar, widget `docs/data/widget.json` dosyasını okur.

## Yeni sezon dosyası eklemek
Drive'da dosyayı "Bağlantıya sahip olan herkes" ile paylaşın, bağlantıdaki `/d/` ile `/edit` arasındaki numarayı `sources.json` listesine ekleyin.
