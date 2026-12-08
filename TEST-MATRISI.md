# Test matrisi — otomatik vs entegrasyon

| Gereksinim | Otomatik (cloud) | Gerçek entegrasyon (Windows) |
|------------|------------------|------------------------------|
| MTProto RTMP livestream oluşturma | Mock: `prepareTelegramLivestream` çağrı sırası / URL birleştirme | Gerçek `GetGroupCallStreamRtmpUrl` + `CreateGroupCall` |
| Video/ses iletimi | FFmpeg argüman üretimi + lavfi test yolu (linux) | OBS veya gdigrab → Telegram’da izleme |
| OBS ekran/pencere yakalama | CreateInput ayar nesnesi birim testi | Gerçek OBS sahne/kaynak |
| FFmpeg doğrudan stream URL | `buildFfmpegArgs` url modu | Gerçek RTMPS push |
| Bot start/stop butonları | Callback handler’ların manager’ı çağırması (mock) | Telegraf + gerçek yayın |
| İzleme linki üretimi | `exportViewingLink` / fallback birim | `ExportGroupCallInvite` sonucu |
| Windows kontrol paneli | Express route smoke (loopback) | Tarayıcıda kullanım |
| Güvenli kimlik bilgisi | AES round-trip birim testi | `credentials.enc` ile login |

**Cloud rapor alanları:** `localObsVerified=false` (OBS yoksa), `telegramLiveStreamVerified` yalnızca süreç `live` iken süreç-içi bayrak — izlenebilirlik kanıtı değildir.
