# Selena Telegram Live (Windows)

Tam işlevli Telegram canlı yayın yönetim botu:

- MTProto RTMP livestream oluşturma / durdurma
- OBS ekran & pencere yakalama yönetimi
- FFmpeg doğrudan RTMP A/V (ekran / pencere / URL)
- Bot inline butonları → gerçek start/stop
- Otomatik izleme linki
- Yerel Windows kontrol paneli (`127.0.0.1:8787`)
- AES-GCM şifreli kimlik deposu

## Hızlı başlangıç (Windows)

1. ZIP indir → çıkar
2. `setup.bat`
3. `.env` → `PANEL_SECRET` (min 16 karakter)
4. `start.bat`
5. Panelde MTProto oturum + peer + bot token
6. Bot veya panelden **Yayını Başlat**

Türkçe rehber: **[KURULUM.md](./KURULUM.md)**  
Windows testleri: **[WINDOWS-TESTLERI.md](./WINDOWS-TESTLERI.md)**  
Test ayrımı: **[TEST-MATRISI.md](./TEST-MATRISI.md)**

## Cloud / geliştirici

```bash
npm install
# test .env
cp .env.example .env  # PANEL_SECRET doldurun
npm run test:cloud
```

Cloud **yerel OBS veya Telegram canlı yayın doğrulamaz**.

## İndirme

`npm run pack:windows` → `/opt/cursor/artifacts/selenaholic-telegram-live-windows-*.zip`
