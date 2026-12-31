# Frii

Bloqueador de anuncios libre y simple para el navegador. *Free, simple ad blocker for your browser.*

> Estado: en desarrollo. Se puede construir y cargar a mano; todavía no está en las tiendas.
> *Status: in development. It can be built and loaded by hand; it is not in the stores yet.*

## Qué promete

- **Sin plan pago.** Todas las funciones son gratis. Las donaciones nunca desbloquean nada.
- **Sin "anuncios aceptables".** Nadie paga para que su anuncio pase.
- **Sin datos.** No recolecta navegación ni telemetría, y no hace peticiones a servidores propios.
- **Simple.** Un interruptor y una pantalla, en español y en inglés.
- **Abierto.** El paquete de cada tienda se puede reconstruir desde este repositorio.

## Qué no promete

Bloquear el 100 % de los anuncios siempre. Las plataformas de video cambian a diario y a veces el bloqueo se rompe por unos días. La fecha de los filtros estará siempre visible.

## Cómo funciona

Frii no inventa filtros. Empaqueta las listas y los scripts que mantiene la comunidad y publica versiones con frecuencia. Los créditos y las licencias de cada fuente están en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Navegadores previstos: Chrome, Firefox y Edge (Manifest V3).

## Frii Tools

Segunda extensión de este repositorio, en `tools/`: herramientas pequeñas para quien construye la web. Va aparte de Frii porque las tiendas piden un solo propósito por extensión.

- Las herramientas vienen a la vista; cada una se oculta en Ajustes.
- La extensión pide acceso a las páginas al instalarse, para que las teclas de velocidad funcionen en cualquier video sin más pasos. Solo escucha las teclas `S` y `D` y muestra la velocidad; no lee ni envía nada de la página. Las teclas se apagan en Ajustes.
- **Selector de color:** eliges un color de cualquier parte de la pantalla con el cuentagotas del propio navegador y queda copiado en hexadecimal; también se muestra en RGB y HSL. Guarda hasta 16 colores, que puedes volver a copiar o quitar uno por uno. No necesita acceso a las páginas. Solo en navegadores con cuentagotas propio (Chrome y derivados).
- **Nueva pestaña (solo en Chrome, apagada hasta que la enciendas en Ajustes):** al abrir una pestaña vacía muestra un saludo, el reloj, la fecha, el clima y tus accesos rápidos, cada uno con el logo de su sitio: se le pide al propio sitio el más nítido que publique y se guarda; si no da ninguno, se usa el que el navegador ya tenga. Con el botón ⚙ de la misma página eliges qué se ve, tu nombre para el saludo, la ciudad del clima, el fondo, el icono de la pestaña, el color y la sombra del texto (con cuatro estilos listos: Frii Tools, Frii, Rosé y Neutral, que se pueden cambiar en el JSON), el tamaño y la separación de los iconos, y el tamaño del logo dentro de cada uno. Los accesos van en hasta 6 grupos de 20 (por ejemplo Personal y Trabajo) que se cambian con un selector; se arrastran para ordenarlos o pasarlos de grupo, y cada uno puede llevar su propio logo. La pestaña "JSON" muestra todo como un texto que se edita ahí mismo, se copia, se pega, se importa o se exporta (también acepta el archivo de Bonjourr, del que trae los accesos). Al encenderla empieza con la foto del día (viene de [Picsum](https://picsum.photos), y se puede cambiar por la de [Wikimedia Commons](https://commons.wikimedia.org), la Tierra o el espacio de [NASA](https://images.nasa.gov)) y con el clima de la ciudad de tu zona horaria (viene de [Open-Meteo](https://open-meteo.com), que recibe la ciudad y luego sus coordenadas); las dos se cambian o se quitan ahí mismo. Arriba a la derecha, el botón de la cuenta abre las páginas de Google para cambiar, agregar o administrar cuentas; la extensión no lee quién ha iniciado sesión, y la foto del botón la pone cada persona. Desde la ventana de la extensión, "Añadir a mi inicio" guarda la página abierta en el grupo que elijas. Apagada, la pestaña vuelve a la página propia del navegador.
- **Bloques en la nueva pestaña:** agregas lo que quieras con HTML, CSS y JavaScript, como un texto en una esquina, un GIF o un personaje que cruza la página en bicicleta. Se escriben a mano o se le piden a un asistente de IA y se pegan. Cada uno corre aislado, sin acceso a tus accesos, a tus pestañas ni a la extensión. Cómo se hacen, con ejemplos: [docs/blocks.md](docs/blocks.md).
- **Tecnologías de la página:** al abrir la ventana se lista con qué está hecha la página abierta (framework, gestor de contenido, analítica y demás), con su versión cuando se puede saber. Lee solo esa pestaña y solo cuando abres la ventana con la sección a la vista; todo se compara en tu equipo y nada se envía. Las más comunes muestran su logo, que viene dentro de la extensión; las demás, su inicial. Para saber qué sirve la página (servidor, red de distribución) le pide al mismo sitio su dirección una vez más y lee las cabeceras de la respuesta; esa consulta va solo a ese sitio.
- **Velocidad de video:** la ventana muestra la velocidad del video de la pestaña y deja cambiarla con los botones o escribiendo un valor. `S` baja y `D` sube la velocidad en cualquier página, de a 0,1; no actúa mientras escribes en un campo. La velocidad se ve siempre sobre el video que estás viendo. En Ajustes se apagan los atajos y se eligen otras dos teclas.
- **Ventana a tu medida:** cada herramienta se pliega, se arrastra para cambiar el orden y se oculta desde Ajustes.

Lo que comparten las dos extensiones (idioma, tipografía, estilos y piezas de interfaz) vive en `common/`.

| Comando | Qué hace |
| :-- | :-- |
| `pnpm dev:tools` | Abre un navegador con Frii Tools cargada. |
| `pnpm build:tools` | Compila en `tools/.output/chrome-mv3`. |

## Qué viene

Las ideas para más adelante están en [BACKLOG.md](BACKLOG.md).

## Apoyar

Frii no tiene plan pago ni anuncios, y no vende datos ([política de privacidad](PRIVACY.md)). Se sostiene con donaciones: [github.com/sponsors/fabianmedina09](https://github.com/sponsors/fabianmedina09).

## Desarrollo

Requiere Node 24 y pnpm.

```bash
pnpm install
pnpm prepare:all     # baja el motor y genera los filtros, ambos fijados por commit
pnpm update:filters  # mueve los filtros al último commit de las listas
pnpm build           # Chrome y Edge: .output/chrome-mv3
pnpm build:firefox   # Firefox: .output/firefox-mv3
pnpm test            # pruebas de unidad
pnpm test:e2e        # carga la extensión en Chromium contra una página de prueba local
```

Para probarla en Chrome: `chrome://extensions`, activar "Modo de desarrollador", "Cargar descomprimida" y elegir `.output/chrome-mv3`. En Firefox: `about:debugging`, "Este Firefox", "Cargar complemento temporal" y elegir `.output/firefox-mv3/manifest.json`.

Los scripts de página corren solo en YouTube y JKAnime. `sources.json` fija por commit el motor y las listas de filtros. Lo generado (`generated/` y `public/generated/`) está versionado: actualizar los filtros es siempre un pull request con su diferencia a la vista, porque esos filtros deciden qué código corre en la página.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Para reportar una vulnerabilidad, sigue [SECURITY.md](SECURITY.md); no abras un issue público.

## Licencia

[GPL-3.0](LICENSE).

---

## In English

Frii is a free and open-source ad blocker. No paid plan, no "acceptable ads", no data collection, no requests to servers of our own. It packages community-maintained filter lists and ships updates often. It does not promise to block every ad at all times.

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute and [SECURITY.md](SECURITY.md) to report a vulnerability. Licensed under [GPL-3.0](LICENSE).

## Qué hace hoy

- **En cualquier sitio:** bloquea las peticiones de anuncios y rastreadores con reglas de red (`declarativeNetRequest`), generadas desde EasyList y las listas de uBlock Origin con el conversor del propio uBlock Origin. Incluye las que reconocen un anuncio por la forma de su dirección, para las redes que cambian de dominio cada pocos días. Solo se empaquetan reglas que bloquean o permiten una petición; ninguna puede redirigir ni reescribir.
- **En cualquier sitio:** oculta los anuncios que quedan dentro de la página. La extensión solo mira qué ids y clases usa la página para elegir las reglas que aplican; no lee su contenido ni lo envía a ningún lado.
- **En YouTube:** además quita los anuncios del reproductor.
- **En JKAnime:** además frena las ventanas emergentes y el recuadro falso de "¿Eres mayor de 18 años?".
- **Avisos de cookies y otras molestias** (boletines, avisos de notificaciones, botones de redes): se ocultan desde la instalación, y cada lista se apaga con su interruptor. Ocultar un aviso de cookies no acepta ni rechaza nada: el sitio queda como si no hubieras respondido.
- **Pausa por sitio:** en un sitio en pausa Frii no bloquea, no oculta y no corre nada.

## Permisos

| Permiso | Para qué |
| :-- | :-- |
| `declarativeNetRequest` | Bloquear peticiones de anuncios en cualquier sitio. No da acceso al contenido de las páginas. |
| `declarativeNetRequestFeedback` | Contar cuántas peticiones se bloquearon. |
| `activeTab` | Mostrar en la ventana el sitio de la pestaña actual, solo al hacer clic en el ícono. |
| `scripting` y acceso a los sitios web | Ocultar los anuncios dentro de las páginas y, en YouTube y JKAnime, frenar los del reproductor y las ventanas emergentes. |
| `storage` | Guardar tus ajustes y el contador en tu navegador, y compartir los ajustes con tus otros equipos por la sincronización del navegador. |

## Pruebas

| Comando | Qué comprueba |
| :-- | :-- |
| `pnpm typecheck` | Tipos. |
| `pnpm test:coverage` | Pruebas de unidad con cobertura. El mínimo está en `vitest.config.ts` y solo sube. |
| `pnpm build && pnpm build:tools && pnpm test:e2e` | Las dos extensiones cargadas en Chromium, contra páginas locales: bloqueo de red, ocultación, contador y pausas en Frii; teclas de velocidad e indicador sobre el video en Frii Tools. |

Cada pull request corre todo esto en GitHub (`.github/workflows/ci.yml`), y además comprueba que los archivos generados coincidan con las fuentes fijadas en `sources.json`.
