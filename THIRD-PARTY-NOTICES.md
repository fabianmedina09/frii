# Avisos de terceros

Frii reutiliza trabajo de la comunidad. Aquí se lista cada fuente con su licencia a medida que se incorpora al paquete.

| Fuente | Qué aporta | Licencia |
| :-- | :-- | :-- |
| [uBlock Origin](https://github.com/gorhill/uBlock), de Raymond Hill y colaboradores | El código de los scriptlets que se ejecutan en la página (`src/js/resources` y sus auxiliares). Se empaqueta sin modificar, fijado por commit en `sources.json`. | GPL-3.0-or-later |
| [uAssets](https://github.com/uBlockOrigin/uAssets), del equipo de uBlock Origin | Los filtros (`filters/filters.txt` y `filters/quick-fixes.txt`). De ellos se toman, al construir, los que aplican a los sitios cubiertos. `test/fixtures/youtube-filters.txt` es un extracto usado solo en pruebas. | GPL-3.0 |

El commit exacto de cada fuente queda en `generated/meta.json` dentro del paquete.

Fuentes previstas: listas de EasyList. Se agregan a esta tabla, con su enlace y su licencia, en el mismo cambio que las incorpore.
