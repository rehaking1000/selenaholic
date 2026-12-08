# Proje ZIP indirme

## Bu ajan çalışmasından

Tam paket (kaynak + yapılandırma + Windows betikleri, `node_modules` hariç — `setup.bat` kurar):

- **Sabit ad:** `/opt/cursor/artifacts/selenaholic-telegram-live-windows.zip`
- **Tarihli kopya:** `/opt/cursor/artifacts/selenaholic-telegram-live-windows-YYYY-MM-DD.zip`

Cursor Cloud ajan arayüzündeki **Artifacts** bölümünden bu ZIP dosyasını indirin.

## Kaynak kontrolünden

PR dalı: `cursor/obs-telegram-windows-947b`  
Origin’den dalı ZIP olarak da indirebilirsiniz; ardından Windows’ta `setup.bat` çalıştırın.

```bash
npm run pack:windows
```
