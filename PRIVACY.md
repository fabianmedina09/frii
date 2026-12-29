# Política de privacidad · Privacy policy

Vale para las dos extensiones de este repositorio: **Frii** y **Frii Tools**. Última actualización: 2026-12-28.

*It covers both extensions in this repository: **Frii** and **Frii Tools**. Last updated: 2026-12-28. English follows the Spanish text.*

## En corto

Ninguna de las dos recoge, envía ni vende datos tuyos. No hay cuentas, analítica, telemetría ni servidores propios. Todo lo que guardan queda en tu navegador y se borra al desinstalar la extensión.

## Frii

**Qué guarda, solo en tu navegador:** si está encendida, los sitios donde la pausaste, qué listas opcionales elegiste, el idioma y cuántos elementos bloqueó (un total y un número por día de los últimos 35 días). El número no dice en qué sitios ocurrió.

**Qué lee de las páginas:** los nombres de las clases y los identificadores de sus elementos, para saber cuáles ocultar. No lee textos, formularios ni contraseñas, y nada de eso sale de tu equipo.

**A qué se conecta:** a nada. Las listas de filtros vienen dentro de la extensión.

## Frii Tools

**Qué guarda, solo en tu navegador:** qué herramientas ves y en qué orden, las teclas de velocidad, el idioma, los colores que guardaste y, si usas la nueva pestaña, tu nombre para el saludo, la ciudad del clima, tus accesos rápidos y sus logos.

**Qué lee de las páginas:** al abrir la ventana con la sección de tecnologías a la vista, lee de la pestaña abierta las señales que dicen con qué está hecha (etiquetas, scripts y cabeceras) y las compara en tu equipo. Las teclas de velocidad solo escuchan las dos teclas elegidas. Nada de esto se envía.

**A qué se conecta, y solo si usas esa función:**

| Función | Servicio | Qué recibe |
| :-- | :-- | :-- |
| Clima de la nueva pestaña | [Open-Meteo](https://open-meteo.com) | La ciudad de la zona horaria de tu equipo, o la que escribas, y luego sus coordenadas |
| Foto del día de la nueva pestaña | [Picsum](https://picsum.photos) | La fecha del día |
| Logo de un acceso rápido que el navegador no tiene | El sitio de ese acceso | Una consulta a su `favicon.ico`, una vez, sin cookies |
| Tecnologías de la página | El sitio que estás viendo | Una consulta más a la misma dirección, para leer sus cabeceras |

Esos servicios ven tu dirección IP, como cualquier sitio que visitas. La nueva pestaña viene apagada; al encenderla, el clima y la foto del día empiezan activos y se quitan desde la misma página. No se pide la ubicación del equipo.

## Lo que no hacemos

- No vendemos ni cedemos datos a terceros.
- No usamos datos para publicidad, perfiles ni para decidir sobre crédito.
- No hay código remoto: todo el código viene dentro del paquete y se puede reconstruir desde este repositorio.

El uso de la información cumple la política de datos de usuario de Chrome Web Store, incluidos los requisitos de uso limitado.

## Contacto y cambios

Dudas o reportes: [abre un issue](https://github.com/fabianmedina09/frii/issues). Una vulnerabilidad se reporta en privado, como dice [SECURITY.md](SECURITY.md). Si esta política cambia, el cambio queda en el historial de este archivo.

---

## In short

Neither extension collects, sends or sells your data. There are no accounts, analytics, telemetry or servers of our own. Everything they keep stays in your browser and is removed when you uninstall the extension.

## Frii

**What it keeps, only in your browser:** whether it is on, the sites where you paused it, the optional lists you chose, the language, and how many items it blocked (a total and one number per day for the last 35 days). The number does not say on which sites.

**What it reads from pages:** the class names and ids of their elements, to know which to hide. It does not read text, forms or passwords, and none of it leaves your computer.

**What it connects to:** nothing. The filter lists ship inside the extension.

## Frii Tools

**What it keeps, only in your browser:** which tools you see and their order, the speed keys, the language, the colours you saved and, if you use the new tab page, your name for the greeting, the weather city, your shortcuts and their logos.

**What it reads from pages:** when you open the window with the technologies section showing, it reads from the open tab the signals that tell what it is built with (tags, scripts and headers) and compares them on your computer. The speed keys only listen for the two chosen keys. None of this is sent.

**What it connects to, and only if you use that feature:**

| Feature | Service | What it receives |
| :-- | :-- | :-- |
| Weather on the new tab page | [Open-Meteo](https://open-meteo.com) | The city of your computer's time zone, or the one you type, and then its coordinates |
| Photo of the day on the new tab page | [Picsum](https://picsum.photos) | The day's date |
| Logo of a shortcut the browser does not have | That shortcut's site | One request for its `favicon.ico`, once, without cookies |
| Technologies of the page | The site you are viewing | One more request to the same address, to read its headers |

Those services see your IP address, like any site you visit. The new tab page comes switched off; once you turn it on, the weather and the photo of the day start active and can be removed on the page itself. Your device's location is never requested.

## What we do not do

- We do not sell or hand data to third parties.
- We do not use data for advertising, profiling or creditworthiness.
- There is no remote code: all code ships in the package and can be rebuilt from this repository.

The use of information complies with the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact and changes

Questions or reports: [open an issue](https://github.com/fabianmedina09/frii/issues). A vulnerability is reported in private, as [SECURITY.md](SECURITY.md) says. If this policy changes, the change stays in this file's history.
