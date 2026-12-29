# Publicar en Chrome Web Store

Lo que hace falta para subir Frii y Frii Tools. Los textos de cada ficha están en [frii.md](frii.md) y [frii-tools.md](frii-tools.md); la política de privacidad, en [PRIVACY.md](../PRIVACY.md).

## 1 · Armar los paquetes y las imágenes

```bash
pnpm install && pnpm zip && pnpm zip:tools && pnpm build && pnpm build:tools && pnpm store:assets
```

| Qué | Dónde queda |
| :-- | :-- |
| Paquete de Frii | `.output/frii-<versión>-chrome.zip` |
| Paquete de Frii Tools | `tools/.output/frii-tools-<versión>-chrome.zip` |
| Capturas (1280 × 800) e imagen pequeña (440 × 280) | `store/assets/<extensión>/<idioma>/` |

Las imágenes no se versionan: se dibujan desde la extensión compilada, con datos de ejemplo.

## 2 · Cuenta de desarrollador

Se crea una sola vez en el [panel de desarrollador](https://chrome.google.com/webstore/devconsole), con una cuota única. El correo de la cuenta no se puede cambiar después y es el que ve la tienda para avisos.

## 3 · Subir cada extensión

1. "Nuevo elemento" y subir el zip.
2. **Ficha de la tienda:** descripción, categoría, idioma, capturas e imagen pequeña.
3. **Privacidad:** propósito único, justificación de cada permiso, "no uso código remoto", uso de datos y la URL de la política.
4. **Distribución:** pública, todas las regiones.
5. "Enviar a revisión".

## Riesgo de propósito único (Frii Tools)

La tienda pide que cada extensión tenga [un solo propósito](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines) y su [guía de preguntas](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq) nombra la nueva pestaña como una función que debe ir sola. Frii Tools reemplaza la nueva pestaña y además trae tres herramientas, así que puede ser rechazada. Frii no tiene este riesgo.

## Versiones siguientes

1. Subir el número en `package.json` (Frii) y en `tools/wxt.config.ts` (Frii Tools).
2. Armar el zip y subirlo en "Paquete" > "Subir paquete nuevo" del mismo elemento.
3. "Enviar a revisión". Los textos solo se tocan si cambian.

Toda versión pasa por [revisión](https://developer.chrome.com/docs/webstore/review-process): suele tardar unos días y puede llegar a semanas. Mientras tanto sigue publicada la anterior. Al aprobarse, Chrome la instala solo a quienes ya tienen la extensión.
