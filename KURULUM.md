# Selena Telegram Canlı Yayın — Türkçe Kurulum (güncel)

Bu paket Windows’ta MTProto RTMP livestream + OBS/FFmpeg yayın yönetir.  
**Mevcut selenaholic website `main` dalına birleştirilmez.**

## Güvenlik özeti

- Bot **fail-closed**: `TELEGRAM_ALLOWED_USER_IDS` boşsa kimse komut çalıştıramaz.
- Panel **PANEL_SECRET** oturumu + Origin/`Sec-Fetch-Site` koruması.
- Ekran/pencere yakalama için **önizleme + zorunlu onay** olmadan LIVE yok.
- FFmpeg’te sessiz `anullsrc` **yasak**; gerçek `AUDIO_DEVICE` gerekir.
- OBS’te zaten açık yayına dokunulmaz; yalnızca bu uygulamanın başlattığı yayın durdurulur.
- Canvas: **1920×1080** sığdırma.
- Yedek izleme linki: `https://t.me/SelenaCanliTV?livestream`

## 1. Kurulum

1. ZIP’i çıkarın (website klasörüne karıştırmayın).
2. Node.js 18+ kurun.
3. OBS 28+ (WebSocket açık) ve/veya FFmpeg PATH’te.
4. `setup.bat`
5. `.env` düzenleyin:

```env
PANEL_SECRET=en-az-16-karakter-gizli
TELEGRAM_BOT_TOKEN=...
TELEGRAM_ALLOWED_USER_IDS=123456789
TELEGRAM_API_ID=...
TELEGRAM_API_HASH=...
TELEGRAM_PEER=@SelenaCanliTV
AUDIO_DEVICE=Stereo Mix
```

6. `start.bat` → `http://127.0.0.1:8787` → PANEL_SECRET ile giriş.

## 2. İlk yayın (zorunlu sıra)

1. Panelde kaynak seçin (monitör / pencere / URL).
2. FFmpeg kullanıyorsanız ses cihazını yazın.
3. **Önizleme Oluştur** → içeriği kontrol edin.
4. **Yakalamayı Onayla**.
5. **Yayını Başlat (LIVE)** — encoder doğrulanmadan LIVE yazılmaz.
6. İzleme: panel linki veya https://t.me/SelenaCanliTV?livestream
7. Durdur: panel / bot / **`stop.bat`**

## 3. Betikler

| Dosya | Görev |
|-------|--------|
| `setup.bat` | Kurulum |
| `start.bat` | Panel + bot |
| `stop.bat` | Sahiplenilen yayını güvenli durdur + MTProto cleanup |
| `diagnose.bat` | Tanı |
| `panel.bat` | Panel URL |

## 4. Bot

Allowlist **zorunlu**. Boş bırakılırsa bot her isteği reddeder.

## 5. Sorun giderme

| Belirti | Çözüm |
|---------|--------|
| Bot “fail-closed” | `TELEGRAM_ALLOWED_USER_IDS` ekleyin |
| Önizleme/onay hatası | Panelden Preview → Approve |
| FFmpeg AUDIO_DEVICE | Gerçek dshow cihaz adı |
| OBS zaten yayın yapıyor | Elle durdurun; Selena ilgisiz yayına dokunmaz |
| stop.bat login hatası | `start.bat` açık + doğru PANEL_SECRET |

## 6. Test ayrımı

- Cloud: birim/smoke (`npm run test:cloud`) — gerçek OBS/Telegram ingest iddia etmez.
- Windows: `WINDOWS-TESTLERI.md`
