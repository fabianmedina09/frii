# Frii Tools · ficha de Chrome Web Store

> **Antes de enviar:** la tienda pide un solo propósito por extensión y nombra la nueva pestaña como una función que debe ir sola. Ver "Riesgo de propósito único" en [README.md](README.md).

## Ficha

| Campo | Valor |
| :-- | :-- |
| Categoría | Herramientas para desarrolladores |
| Idioma principal | Español; se agrega inglés |
| Sitio web | https://github.com/fabianmedina09/frii |
| Soporte | https://github.com/fabianmedina09/frii/issues |
| Política de privacidad | https://github.com/fabianmedina09/frii/blob/main/PRIVACY.md |
| Imágenes | `store/assets/frii-tools/<idioma>/` (se generan con `pnpm store:assets`) |

### Descripción (español)

```text
Frii Tools reúne herramientas pequeñas para quien construye la web. Son libres, gratis y sin anuncios.

• Selector de color: toma un color de cualquier parte de la pantalla y lo copia en hexadecimal, RGB o HSL. Guarda hasta 16.
• Tecnologías de la página: muestra con qué está hecha la página abierta (framework, gestor de contenido, servidor, analítica), con su versión cuando se puede saber.
• Velocidad de video: cambia la velocidad de cualquier video desde la ventana o con dos teclas que tú eliges.
• Nueva pestaña opcional: saludo, reloj, clima, foto del día y tus accesos rápidos en grupos, como Personal y Trabajo. Cambias colores, tamaños y logos, o editas todo como un JSON. Viene apagada y se enciende en Ajustes.
• Los mismos ajustes en tus otros equipos, con la sincronización de tu navegador.

Cada herramienta se pliega, se reordena y se oculta. En español y en inglés.

Sin datos: no recoge tu navegación ni tiene telemetría. Todo se compara en tu equipo.

Código, créditos y licencias: https://github.com/fabianmedina09/frii
```

### Description (English)

```text
Frii Tools gathers small tools for people who build the web. They are free, open and ad-free.

• Colour picker: pick a colour from anywhere on the screen and copy it as hex, RGB or HSL. Keeps up to 16.
• Page technologies: shows what the open page is built with (framework, CMS, server, analytics), with the version when it can be known.
• Video speed: change the speed of any video from the window or with two keys you choose.
• Optional new tab page: greeting, clock, weather, photo of the day and your shortcuts in groups, such as Personal and Work. Change colours, sizes and logos, or edit everything as one JSON. It comes switched off and is turned on in Settings.
• The same settings on your other computers, with your browser's own sync.

Each tool folds, reorders and hides. In Spanish and English.

No data: it does not collect your browsing and has no telemetry. Everything is compared on your computer.

Code, credits and licences: https://github.com/fabianmedina09/frii
```

## Pestaña "Privacidad"

**Propósito único**

```text
Frii Tools is a toolbox for inspecting and working with the web page in front of you: pick a colour from it, see what it is built with, and control the speed of its video.
```

**Justificación de permisos**

| Permiso | Texto |
| :-- | :-- |
| `storage` | `Keeps the user's settings, saved colours and shortcuts. They are also kept in the browser's own sync storage, so the user's other computers share them; this can be switched off.` |
| `scripting` | `Runs the technology check and the video speed control in the current tab when the user opens the popup.` |
| `activeTab` | `Reads the current tab when the popup opens, to list its technologies and its video speed.` |
| `favicon` | `Shows the logo of each shortcut on the optional new tab page from the browser's own favicon store.` |
| Acceso a sitios (`http://*/*`, `https://*/*`) | `The video speed keys must work on any page that has a video, without a prompt on each site. The content script listens only for the two chosen keys and shows the speed; it reads nothing else and sends nothing.` |

**Código remoto:** No, no uso código remoto.

**Uso de datos:** marcar solo "Ubicación" (la nueva pestaña envía al servicio del clima la ciudad de la zona horaria o la que se escriba). Marcar las tres certificaciones.

## Distribución

Pública, todas las regiones, gratis.
