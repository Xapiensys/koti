# ⚡ Koti — Cotizador en 30 segundos (Xapiensys)

Crea cotizaciones y notas de atención ultra presentables en **30 segundos**, tan fácil como enviar un mensaje de WhatsApp o dictar por voz. Diseñado para técnicos, contratistas, talleres independientes y profesionales de servicios en Perú y Latinoamérica.

- **Web / iPhone / Mac (PWA instalable):** https://xapiensys.com/koti/index.html
- **Panel oficial de productos:** https://xapiensys.com/productos#koti
- **Windows 10/11 (`.exe` portable):** Descarga directa desde Releases (`Koti-PC.exe`)
- **Android 7+ (`.apk` ligero):** Descarga directa desde Releases (`Koti.apk`)

## Comandos locales

```bash
npm install
npm test        # Pruebas unitarias del parser natural y sistema de licencias Pro
npm run dev     # Servidor de desarrollo local
npm run build   # Build de producción (dist/)
```

## Generar una licencia Koti Pro para un cliente (Yape / Plin / WhatsApp)

Cuando un cliente solicita activar **Koti Pro** enviando su código `KT-XXXXXX` al WhatsApp de Xapiensys:

```bash
node scripts/generar-licencia.mjs KT-8F4A2C
```
