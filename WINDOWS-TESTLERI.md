# Windows entegrasyon testleri (manuel / gerçek)

Bu maddeler **otomatik cloud testlerinin yerine geçmez**. Cloud’da OBS ve Telegram canlı ingest **doğrulanmamıştır**.

## Önkoşullar

- [ ] `setup.bat` + `PANEL_SECRET`
- [ ] MTProto oturum (panel veya `npm run auth`)
- [ ] Bot token + **boş olmayan** `TELEGRAM_ALLOWED_USER_IDS` (fail-closed)
- [ ] Peer kanal/grup (yayın yetkisi)
- [ ] OBS WebSocket açık **veya** FFmpeg PATH’te + `AUDIO_DEVICE`
- [ ] Panel girişi + kaynak **önizleme/onay** olmadan start reddedilmeli

## MTProto livestream

- [ ] Panel/bot ile start → `CreateGroupCall` hatasız
- [ ] RTMP url/key üretildi (panel snapshot’ta maskeli görünür)
- [ ] İzleme linki: export veya `https://t.me/SelenaCanliTV?livestream`

## OBS yolu

- [ ] Zaten açık yabancı yayına start reddedilir
- [ ] `SelenaLive` + 1920x1080 sığdırma
- [ ] Yalnızca sahiplenilen yayın `stop.bat`/panel ile durur

## FFmpeg yolu

- [ ] `AUDIO_DEVICE` yoksa start hata verir (sessiz yok)
- [ ] 1920x1080 scale/pad
- [ ] Süreç çökerse MTProto cleanup çalışır

## Bot / panel

- [ ] Allowlist dışı kullanıcı reddedilir
- [ ] Panel oturumsuz API 401
- [ ] Cross-site Origin 403
- [ ] Önizleme onayı olmadan monitor/window start yok

## Kanıt kaydı

| Test | Tarih | Sonuç | Kanıt |
|------|-------|-------|-------|
| Fail-closed bot | | | |
| Preview/onay | | | |
| LIVE doğrulama | | | |
| stop.bat | | | |
| SelenaCanliTV link | | | |
