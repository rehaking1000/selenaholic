# Windows entegrasyon testleri (manuel / gerçek)

Bu maddeler **otomatik cloud testlerinin yerine geçmez**. Cloud’da OBS ve Telegram canlı ingest **doğrulanmamıştır**.

## Önkoşullar

- [ ] `setup.bat` + `PANEL_SECRET`
- [ ] MTProto oturum (panel veya `npm run auth`)
- [ ] Bot token + izinli kullanıcı id
- [ ] Peer kanal/grup (yayın yetkisi)
- [ ] OBS WebSocket açık **veya** FFmpeg PATH’te

## MTProto livestream

- [ ] Panel/bot ile start → `CreateGroupCall` hatasız
- [ ] RTMP url/key üretildi (panel snapshot’ta maskeli görünür)
- [ ] İzleme linki üretildi / kanal linki düştü

## OBS yolu

- [ ] `SelenaLive` sahnesi + monitor/window capture oluştu
- [ ] OBS yayın durumu aktif
- [ ] Telegram’da video+ses görünüyor

## FFmpeg yolu

- [ ] Motor=FFmpeg ile start
- [ ] `ffmpeg` süreci çalışıyor (`diagnose` / Görev Yöneticisi)
- [ ] Telegram’da video+ses görünüyor
- [ ] URL modu: `DIRECT_INPUT_URL` ile dosya/HTTP girdi akıyor

## Bot butonları

- [ ] «OBS ile Başlat» gerçekten yayını başlatıyor
- [ ] «FFmpeg ile Başlat» gerçekten yayını başlatıyor
- [ ] «Yayını Durdur» OBS/FFmpeg + GroupCall’i kapatıyor
- [ ] «İzleme Linki» doğru URL veriyor

## Kontrol paneli

- [ ] `http://127.0.0.1:8787` açılıyor
- [ ] Kimlik bilgisi kaydı `credentials.enc` oluşturuyor
- [ ] Uzak IP’den erişim reddediliyor

## Kanıt kaydı

| Test | Tarih | Sonuç | Kanıt |
|------|-------|-------|-------|
| MTProto create | | | |
| OBS A/V | | | |
| FFmpeg A/V | | | |
| Bot start/stop | | | |
| İzleme linki | | | |
