# Selena Telegram Canlı Yayın — Türkçe Kurulum

Bu paket **tam işlevli** bir canlı yayın yönetim sistemidir:

1. **MTProto** ile Telegram RTMP livestream oluşturma (`getGroupCallStreamRtmpUrl` + `createGroupCall rtmp_stream`)
2. **OBS** ekran/pencere yakalama + RTMP yayın
3. **FFmpeg** ile doğrudan RTMP A/V iletimi (ekran / pencere / URL)
4. **Telegram bot butonları** ile gerçek start/stop
5. **Otomatik izleme linki** (`exportGroupCallInvite` veya kanal linki)
6. **Windows yerel kontrol paneli** (`http://127.0.0.1:8787`)
7. **Şifreli yerel kimlik bilgisi** (`data/credentials.enc` + `PANEL_SECRET`)

> Cursor Cloud yerel OBS’inize bağlanamaz. Gerçek yayın Windows’ta doğrulanır.

## 1. Kurulum (Windows)

1. ZIP’i bir klasöre çıkarın.
2. [Node.js 18+](https://nodejs.org/) kurun.
3. FFmpeg motoru kullanacaksanız [FFmpeg](https://ffmpeg.org/download.html) PATH’e ekleyin.
4. OBS Studio 28+ kurun; **Araçlar → WebSocket Sunucu Ayarları** etkin.
5. `setup.bat` çalıştırın.
6. `.env` dosyasını açın:
   - `PANEL_SECRET` → en az 16 karakter (zorunlu)
   - İsteğe bağlı bot token / API alanları (panelden de girilir)
7. `start.bat` → panel tarayıcıda açılır.

## 2. Kimlik bilgileri

### A) Kontrol paneli (önerilen)

1. `http://127.0.0.1:8787`
2. **Güvenli kimlik bilgileri**: API ID/Hash ([my.telegram.org](https://my.telegram.org)), bot token, peer (`@kanal`)
3. **MTProto oturum**: telefon → kod → (2FA) → kaydet
4. Veya CLI: `npm run auth`

### B) Bot

1. [@BotFather](https://t.me/BotFather) ile bot oluşturun.
2. Token’ı panele / `.env` içine yazın.
3. `TELEGRAM_ALLOWED_USER_IDS` ile kendinizi kısıtlayın (önerilir).

### C) Peer

Kanal veya grup sahibi/admin olmalısınız. Örnek: `@selenasocial` veya `-100…`

## 3. Yayın başlatma (otomatik akış)

Panel veya bot **Yayını Başlat** dediğinde sistem:

1. MTProto `GetGroupCallStreamRtmpUrl` → server + key
2. MTProto `CreateGroupCall` (`rtmpStream: true`)
3. İzleme linki üretir
4. Motor:
   - **OBS**: monitor/window capture kaynağı oluşturur, Custom RTMP yazar, `StartStream`
   - **FFmpeg**: `gdigrab` / URL → `libx264`+`aac` → `rtmps://…/s/<key>`
5. Bot/panel izleme linkini gösterir

**Durdur**: FFmpeg/OBS durur + MTProto `DiscardGroupCall`

## 4. Betikler

| Dosya | İşlev |
|-------|--------|
| `setup.bat` | Bağımlılık + `.env` |
| `start.bat` | Panel + bot (`src/app.js`) |
| `diagnose.bat` | Ortam tanısı |
| `panel.bat` | Panel URL’sini açar |

## 5. Güvenlik

- `.env` ve `data/credentials.enc` git’e girmez
- Panel yalnızca `127.0.0.1`
- Stream key loglarda maskelenir
- Key sızarsa panelden revoke ile yeni key alın (start’ta `revoke` seçeneği / yeniden oluşturma)

## 6. Test ayrımı

- **Otomatik (cloud):** `npm run test:cloud` — birim + paket; canlı yayın iddia etmez
- **Entegrasyon (Windows):** `WINDOWS-TESTLERI.md` / `TEST-MATRISI.md`
