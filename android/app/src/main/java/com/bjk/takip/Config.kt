package com.bjk.takip

object Config {
    /** Uygulamanın yayınlandığı GitHub Pages adresi. */
    const val SITE = "https://appassets.androidplatform.net/assets/index.html"
    /** widget.json içindeki göreli resim yolları (img/...) bu adrese göre çözülür. */
    const val PAGES = "https://yilmazibrahimtr.github.io/bjk-takip/"
    // 2.61: puan durumu/fikstür verisi Drive Excel aktarımının yazdığı daldan okunur (Pages kopyası geride kalabiliyordu).
    const val WIDGET_JSON = "https://raw.githubusercontent.com/yilmazibrahimtr/bjk-takip/tamga-development/docs/data/widget.json"
}
