# Selena OBS ↔ Telegram — Türkçe Kurulum Rehberi

Bu paket, **Windows** bilgisayarınızda OBS Studio ile Telegram canlı yayınını yapılandırmanıza ve yardımcı betikleri çalıştırmanıza yöneliktir.

> **Önemli:** Cursor Cloud yerel OBS kurulumunuza veya Telegram RTMP yayınınıza bağlanamaz. Bu rehberdeki canlı yayın adımları **sizin Windows PC’nizde** yapılmalıdır.

## Gereksinimler

| Bileşen | Not |
|--------|-----|
| Windows 10/11 | Hedef platform |
| [Node.js 18+](https://nodejs.org/) | LTS önerilir |
| [OBS Studio 28+](https://obsproject.com/) | Dahili WebSocket sunucusu |
| Telegram Masaüstü | RTMP Server URL + Stream Key için |
| (İsteğe bağlı) Telegram Bot | Yayına geçince bildirim |

## Hızlı kurulum

1. Bu projeyi ZIP olarak indirip bir klasöre çıkarın (ör. `C:\Selena\obs-telegram`).
2. **`setup.bat`** dosyasına çift tıklayın.
   - Node.js kontrolü yapar
   - `.env` yoksa `.env.example` dosyasından oluşturur
   - `npm install` çalıştırır
3. `.env` dosyasını Not Defteri ile açıp değerleri doldurun (aşağıya bakın).
4. OBS’te WebSocket’i açın (bir sonraki bölüm).
5. **`diagnose.bat`** çalıştırın — sorunları listeler.
6. **`start.bat`** ile yardımcıyı başlatın.

## OBS WebSocket ayarı

1. OBS Studio’yu açın.
2. **Araçlar → WebSocket Sunucu Ayarları**
3. **WebSocket sunucusunu etkinleştir** işaretli olsun.
4. Port varsayılan: `4455`
5. İsterseniz bir şifre belirleyin; aynı şifreyi `.env` içinde `OBS_PASSWORD=` satırına yazın.
6. **Bağlantı bilgisini göster** ile doğrulayın.

## Telegram RTMP anahtarı

1. Telegram Masaüstü’nde kanal veya grubu açın (yayın yetkisi gerekir).
2. Canlı yayın / video sohbetini başlatın → **Başka uygulamayla yayınla** (veya benzeri).
3. **Server URL** ve **Stream Key** değerlerini kopyalayın.
4. `.env` içine yapıştırın:

```env
TELEGRAM_RTMP_SERVER=rtmps://dc4-1.rtmp.t.me/s/
TELEGRAM_STREAM_KEY=buraya_anahtar
```

5. Bu pencereyi kapatmayın; OBS yayın gönderdikten sonra Telegram’da **Yayını Başlat** demeniz gerekir.

## .env alanları

| Alan | Zorunlu | Açıklama |
|------|---------|----------|
| `OBS_HOST` | Evet | Genelde `127.0.0.1` |
| `OBS_PORT` | Evet | Genelde `4455` |
| `OBS_PASSWORD` | OBS’te şifre varsa | WebSocket şifresi |
| `TELEGRAM_RTMP_SERVER` | RTMP’yi OBS’e yazacaksanız | Telegram Server URL |
| `TELEGRAM_STREAM_KEY` | RTMP’yi OBS’e yazacaksanız | Telegram Stream Key |
| `TELEGRAM_BOT_TOKEN` | Hayır | Bildirim için BotFather token |
| `TELEGRAM_CHAT_ID` | Hayır | Bildirim chat/kanal id |
| `AUTO_START_OBS_STREAM` | Hayır | `true` ise start’ta OBS yayını başlatır |

## Betikler

| Dosya | Görev |
|-------|--------|
| `setup.bat` | İlk kurulum |
| `start.bat` | OBS’e bağlan, durum göster |
| `start.bat --apply-rtmp` | Telegram RTMP’yi OBS Custom servisine yaz |
| `start.bat --start` | OBS’te yayını başlat |
| `start.bat --notify` | Telegram bot bildirimi dene |
| `diagnose.bat` | Dosya, bağımlılık, port, OBS, bot tanısı |

## Elle OBS ayarı (betiksiz)

Yardımcı kullanmadan da yayın yapabilirsiniz:

1. OBS → **Ayarlar → Yayın**
2. Hizmet: **Özel…**
3. Sunucu = Telegram Server URL  
4. Yayın anahtarı = Telegram Stream Key  
5. OBS’te **Yayını Başlat** → Telegram’da önizleme gelince **Yayını Başlat**

## Sorun giderme

| Belirti | Olası çözüm |
|---------|-------------|
| `Node.js bulunamadı` | nodejs.org LTS kurun, terminali yeniden açın |
| OBS zaman aşımı | OBS açık mı? WebSocket etkin mi? Port/şifre doğru mu? |
| RTMP format hatası | URL’yi Telegram’dan yeniden kopyalayın (`rtmps://…rtmp.t.me/s/`) |
| Bot getMe hatası | Token’ı BotFather’dan yenileyin; botu sohbete ekleyin |
| Telegram’da siyah ekran | Önce OBS yayını, sonra Telegram’da Start; anahtar doğru mu? |

## Güvenlik

- `.env` dosyasını **asla** git’e veya genel paylaşıma eklemeyin.
- Stream key sızarsa Telegram yayın penceresinden **iptal / yenile** yapın.
- Bot token’ı yalnızca bildirim için kullanın; service-role veya admin anahtarı değildir.

## Kanıt sınırları

Bu bulut oturumunda şunlar **doğrulanmamıştır** (kanıt yok):

- Yerel OBS kurulumunuz ve sahne düzeniniz
- Gerçek Telegram RTMP canlı yayın ingest’i
- Uçtan uca video izlenebilirliği

Bunları Windows PC’nizde `WINDOWS-TESTLERI.md` listesine göre kontrol edin.
