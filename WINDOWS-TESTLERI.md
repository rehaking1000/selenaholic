# Windows’ta yapılması gereken entegrasyon testleri

Aşağıdaki maddeler **Cursor Cloud’da otomatik olarak doğrulanamaz**. Bunları kendi Windows bilgisayarınızda işaretleyin.

## Ortam

- [ ] Node.js 18+ kurulu (`node -v`)
- [ ] `setup.bat` hatasız tamamlandı
- [ ] `.env` dolduruldu (OBS + isteğe bağlı Telegram alanları)
- [ ] OBS Studio 28+ kurulu ve açılıyor

## OBS WebSocket

- [ ] OBS → Araçlar → WebSocket Sunucu Ayarları → etkin
- [ ] Port `.env` ile aynı (varsayılan 4455)
- [ ] Şifre varsa `OBS_PASSWORD` doğru
- [ ] `diagnose.bat` → TCP ve OBS WebSocket **OK**
- [ ] `diagnose.bat` sahne listesini ve OBS sürümünü gösteriyor

## Telegram RTMP (canlı yayın)

- [ ] Telegram Masaüstü’nden Server URL + Stream Key alındı
- [ ] `.env` içinde `TELEGRAM_RTMP_SERVER` / `TELEGRAM_STREAM_KEY` dolu
- [ ] `start.bat --apply-rtmp` OBS Custom yayın ayarını güncelliyor **veya** OBS’te elle Custom RTMP girildi
- [ ] OBS’te bir sahne/kaynak var (ekran, kamera, vb.)
- [ ] OBS **Yayını Başlat** sonrası Telegram önizlemesi geliyor
- [ ] Telegram’da **Yayını Başlat** ile izleyiciler görüyor
- [ ] Ses + görüntü senkron ve kabul edilebilir kalitede

## İsteğe bağlı bot bildirimi

- [ ] BotFather token + chat id `.env` içinde
- [ ] `diagnose.bat` → Bot getMe **OK**
- [ ] `start.bat --notify` mesajı sohbete düşüyor
- [ ] (İsteğe bağlı) `--start` ile yayına geçince bildirim geliyor

## Negatif / güvenlik kontrolleri

- [ ] Yanlış OBS şifresinde anlamlı hata mesajı
- [ ] Boş/yanlış RTMP anahtarında yayın başarısız oluyor (yanlışlıkla başka yere gitmiyor)
- [ ] `.env` paylaşılmıyor; stream key sızıntısında Telegram’dan yenilendi

## Kanıt kaydı (sizin doldurmanız için)

| Test | Tarih | Sonuç | Not |
|------|-------|-------|-----|
| diagnose.bat | | | |
| OBS WebSocket | | | |
| Telegram canlı yayın | | | |
| Bot bildirimi | | | |

> Cloud ajanı bu tabloyu sizin yerinize doldurmuş **sayılamaz**. Yerel OBS veya Telegram streaming’in doğrulandığı **iddia edilemez** ta ki siz kanıt üretene kadar (ekran görüntüsü, diagnose çıktısı, yayın linki).
