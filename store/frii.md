# Frii · ficha de Chrome Web Store

Textos para copiar en el panel. El resumen corto sale solo del paquete (`extDescription`).

## Ficha

| Campo | Valor |
| :-- | :-- |
| Categoría | Privacidad y seguridad |
| Idioma principal | Español; se agrega inglés |
| Sitio web | https://github.com/fabianmedina09/frii |
| Soporte | https://github.com/fabianmedina09/frii/issues |
| Política de privacidad | https://github.com/fabianmedina09/frii/blob/main/PRIVACY.md |
| Imágenes | `store/assets/frii/<idioma>/` (se generan con `pnpm store:assets`) |

### Descripción (español)

```text
Frii bloquea anuncios, rastreadores, avisos de cookies y otras molestias. Es libre, gratis y simple.

QUÉ PROMETE
• Sin plan pago. Todas las funciones son gratis; las donaciones no desbloquean nada.
• Sin "anuncios aceptables". Nadie paga para que su anuncio pase.
• Sin datos. No recoge tu navegación, no tiene telemetría y no se conecta a ningún servidor.
• Simple. Un interruptor y una pantalla, en español y en inglés.
• Abierto. El código es público (GPL-3.0) y el paquete se puede reconstruir desde el repositorio.

QUÉ HACE
• Bloquea anuncios y rastreadores con las listas que mantiene la comunidad.
• Oculta avisos de cookies y otras molestias; cada lista se apaga con un clic.
• Se pausa en un sitio con un clic.
• Muestra cuánto bloqueó en la pestaña, en la semana, en el mes y en total.
• Muestra la fecha de los filtros.
• Lleva tus ajustes a tus otros equipos con la sincronización de tu navegador.

QUÉ NO PROMETE
Bloquear el 100 % de los anuncios siempre. Las plataformas de video cambian a diario y a veces el bloqueo se rompe por unos días.

Código, créditos y licencias: https://github.com/fabianmedina09/frii
```

### Description (English)

```text
Frii blocks ads, trackers, cookie notices and other annoyances. It is free, open and simple.

WHAT IT PROMISES
• No paid plan. Every feature is free; donations unlock nothing.
• No "acceptable ads". Nobody pays to let their ad through.
• No data. It does not collect your browsing, has no telemetry and connects to no server.
• Simple. One switch and one screen, in Spanish and English.
• Open. The code is public (GPL-3.0) and the package can be rebuilt from the repository.

WHAT IT DOES
• Blocks ads and trackers with community-maintained lists.
• Hides cookie notices and other annoyances; each list switches off with one click.
• Pauses on a site with one click.
• Shows how much it blocked in the tab, this week, this month and in total.
• Shows the date of the filters.
• Takes your settings to your other computers with your browser's own sync.

WHAT IT DOES NOT PROMISE
Blocking 100% of ads at all times. Video platforms change daily and blocking sometimes breaks for a few days.

Code, credits and licences: https://github.com/fabianmedina09/frii
```

## Pestaña "Privacidad"

**Propósito único**

```text
Frii is an ad blocker: it blocks ads and trackers on the pages the user visits, and hides cookie notices and other page annoyances.
```

**Justificación de permisos**

| Permiso | Texto |
| :-- | :-- |
| `declarativeNetRequest` | `Blocks requests to ad and tracker servers with static rule sets that ship inside the package.` |
| `declarativeNetRequestFeedback` | `Reads how many requests were blocked in the current tab to show that count in the popup. No request details are stored or sent.` |
| `scripting` | `Registers the content scripts that stop ad code on the sites the filter lists cover and hide ad elements.` |
| `storage` | `Keeps the user's settings (on/off, paused sites, chosen lists, language) and the blocked counts. Paused sites, lists and language are also kept in the browser's own sync storage, so the user's other computers share them; this can be switched off.` |
| `activeTab` | `Reads the address of the current tab when the popup opens, to show whether Frii is active on that site and to pause it there.` |
| Acceso a sitios (`http://*/*`, `https://*/*`) | `An ad blocker has to act on every site the user visits: it hides ad elements in pages and stops ad scripts. It reads only element ids and class names, and sends nothing.` |

**Código remoto:** No, no uso código remoto.

**Uso de datos:** no marcar ninguna categoría. Marcar las tres certificaciones (no se venden datos, no se usan para fines ajenos al propósito, no se usan para crédito).

## Distribución

Pública, todas las regiones, gratis.
