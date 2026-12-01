// =============================================================================
// config.js — Backend adres yapılandırması
// =============================================================================
// Bu dosya Talent Trove eklentisinin Django API kök adresini tutar.
//
// İçerik / görev:
// - API_BASE_URL: login, JWT refresh, aday kaydetme ve diğer HTTP çağrılarının
//   bağlandığı sunucu (varsayılan yerel geliştirme: http://127.0.0.1:8000).
// - apiUrl(path): relative path’i tam endpoint URL’sine çevirir.
//
// Ortam (staging / production) değişince yalnızca API_BASE_URL güncellenir;
// diğer popup/SW dosyaları apiUrl üzerinden bu adrese gider.
// popup.html’de ilk yüklenen script’lerden biridir; bağımlılığı yoktur.
// =============================================================================
// Backend kök adresi. Login, refresh ve save çağrıları buradan türetilir.
// Ortam değişince yalnızca bu satırı güncellemek yeterlidir.
const API_BASE_URL = "http://127.0.0.1:8000";

// apiUrl — relative path’i API_BASE_URL ile birleştirir; path / ile başlamıyorsa ekler.
// Kullanım: api.js (save / JWT / fetchJobsApi ve diğer HTTP çağrıları), main.js (login JWT create).
const apiUrl = (path) => `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
