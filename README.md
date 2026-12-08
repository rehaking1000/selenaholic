# Selena OBS ↔ Telegram (Windows)

Windows uyumlu OBS Studio + Telegram canlı yayın yardımcı paketi.

## İndirme / çalıştırma

1. Bu dalı ZIP olarak indirin veya klonlayın.
2. Windows’ta `setup.bat` → `.env` düzenle → `diagnose.bat` → `start.bat`
3. Ayrıntılı Türkçe rehber: **[KURULUM.md](./KURULUM.md)**
4. Yerel kontrol listesi: **[WINDOWS-TESTLERI.md](./WINDOWS-TESTLERI.md)**

## Ne yapar?

- OBS WebSocket (v5) üzerinden bağlantı ve durum okuma
- Telegram RTMP Server/Key format doğrulama
- İsteğe bağlı: RTMP ayarını OBS Custom servisine yazma (`--apply-rtmp`)
- İsteğe bağlı: yayını başlatma (`--start`) ve Telegram bot bildirimi (`--notify`)
- `diagnose.bat` ile kurulum tanısı

## Ne yapmaz / Cloud sınırları

- Cursor Cloud **yerel OBS’inize erişmez**
- Bu depodaki otomatik testler **mock / birim** düzeyindedir
- Gerçek Telegram RTMP ingest **bu ortamda doğrulanmamıştır** (kanıt yok)

## Geliştirici (Linux / Cloud)

```bash
npm install
npm test
npm run test:cloud
node src/diagnose.js
```

## Betikler

| Dosya | Açıklama |
|-------|----------|
| `setup.bat` | Node kontrolü, `.env` oluşturma, `npm install` |
| `start.bat` | `node src/index.js` |
| `diagnose.bat` | `node src/diagnose.js` |
