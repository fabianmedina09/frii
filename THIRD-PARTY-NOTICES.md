# Avisos de terceros

Frii reutiliza trabajo de la comunidad. Aquí se lista cada fuente con su licencia a medida que se incorpora al paquete.

| Fuente | Qué aporta | Licencia |
| :-- | :-- | :-- |
| [uBlock Origin](https://github.com/gorhill/uBlock), de Raymond Hill y colaboradores | El código de los scriptlets que se ejecutan en la página (`src/js/resources` y sus auxiliares). Se empaqueta sin modificar, fijado por commit en `sources.json`. | GPL-3.0-or-later |
| [uAssets](https://github.com/uBlockOrigin/uAssets), del equipo de uBlock Origin | Los filtros (`filters/filters.txt`, `filters/filters-general.txt`, `filters/privacy.txt` y `filters/quick-fixes.txt`). De ellos se toman, al construir, los que aplican a los sitios cubiertos. `test/fixtures/youtube-filters.txt` es un extracto usado solo en pruebas. Las listas opcionales usan además `filters/annoyances-cookies.txt` y `filters/annoyances-others.txt`. | GPL-3.0 |
| [EasyList](https://github.com/easylist/easylist), de sus autores | Las reglas que ocultan anuncios dentro de la página (`easylist/easylist_specific_hide.txt`), solo las de los sitios cubiertos, y las reglas de red de la carpeta `easylist/`, para todos los sitios, junto con EasyPrivacy (`easyprivacy/`) para rastreadores y analítica. De su lista de molestias (`fanboy-addon/`), solo las reglas que ocultan avisos de registro en los sitios nombrados en `sources.json`. Las listas opcionales, apagadas hasta que la persona las activa, usan EasyList Cookie List (`easylist_cookie/`) y las listas de molestias, boletines, notificaciones y redes sociales de `fanboy-addon/`. | GPL-3.0-or-later o CC BY-SA 3.0, a elección ([licencia](https://easylist.to/pages/licence.html)) |
| [EasyList Spanish](https://github.com/easylist/easylistspanish), de sus autores | Solo las reglas que ocultan elementos en los sitios nombrados en `sources.json` (hoy, JKAnime). | La misma de EasyList |
| [WebAppAnalyzer](https://github.com/enthec/webappanalyzer), de Enthec y sus colaboradores | Las huellas de tecnologías que usa Frii Tools (`src/technologies/` y `src/categories.json`), reducidas al construir a las señales que se leen en una página. También los logos de las tecnologías más comunes (`src/images/icons/`), sin cambios; la lista está en `sources.json`. Cada logo es una marca de su dueño y se muestra solo para identificar la tecnología detectada. | GPL-3.0 |
| [Outfit](https://github.com/Outfitio/Outfit-Fonts), de The Outfit Project Authors | La tipografía de las ventanas de Frii y Frii Tools, empaquetada sin cambios desde `@fontsource-variable/outfit`. | SIL Open Font License 1.1 |

El commit exacto de cada fuente queda en `generated/meta.json` dentro del paquete.

Toda fuente nueva se agrega a esta tabla, con su enlace y su licencia, en el mismo cambio que la incorpore.
