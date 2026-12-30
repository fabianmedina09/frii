# Bloques de la nueva pestaña

Un bloque es un pedazo de HTML, CSS y JavaScript que agregas a la nueva pestaña de Frii Tools: una nota en una esquina, un GIF, un personaje que cruza la página.

## Agregar uno

1. En la nueva pestaña, pulsa ⚙ y baja hasta "Bloques".
2. Enciende uno o varios ejemplos de la lista (vienen apagados), o pulsa "Agregar bloque" y pega el código.
3. Pulsa "Guardar". Con "Editar" lo cambias, y con el interruptor lo apagas sin borrarlo.

## Pedírselo a Claude

1. Pulsa "Copiar guía para Claude". Copia las reglas de un bloque.
2. Pégala en Claude y escribe al final qué quieres. Por ejemplo: "un gato pixelado que duerme abajo a la izquierda y se despierta al pulsarlo".
3. Pega la respuesta completa en "Agregar bloque". El nombre, el lugar y el tamaño se llenan solos.

## Ejemplos

| Bloque | Qué hace |
| :-- | :-- |
| [anime-bike.html](../tools/blocks/anime-bike.html) | Nova, mensajera espacial, pasea en bicicleta por la parte de abajo. A la ida frena, guiña un ojo y levanta el pulgar; a la vuelta enciende su propulsor |
| [corner-note.html](../tools/blocks/corner-note.html) | Una nota en la esquina que cambia con la hora, junto a un emoji que puedes cambiar por una imagen o un GIF |

Un GIF en la esquina derecha es así de corto:

```html
<!-- frii-block
name: Mi GIF
place: bottom-right
width: 220
height: 220
click: no
-->
<img src="https://ejemplo.com/mi.gif" alt="" style="width:100%">
```

## El formato

El primer comentario dice dónde va. Sirve para compartir el bloque como un archivo `.html`: quien lo reciba lo pega y queda igual. "Copiar", dentro de "Editar", lo entrega así.

| Campo | Valores |
| :-- | :-- |
| `name` | Hasta 40 letras |
| `place` | `bottom` y `top` (franjas de todo el ancho), `bottom-left`, `bottom-right`, `top-left`, `top-right`, `full` (toda la página, detrás del reloj) |
| `width` | De 40 a 1200 píxeles. No se usa en las franjas ni en `full` |
| `height` | De 40 a 800 píxeles. No se usa en `full` |
| `click` | `yes` si hay algo para pulsar. Con `no`, los clics pasan a lo que está detrás |

El fondo es transparente y `var(--ink)` trae el color del texto de la página.

## Qué puede y qué no

- Puede mostrar imágenes, GIF, audio y tipografías desde una dirección https o incluidos como `data:`.
- No ve tus accesos, tus pestañas, tus ajustes ni la extensión.
- No carga scripts de fuera, no consulta internet con `fetch`, no guarda datos, no abre enlaces y no incluye otras páginas.
- Si carga una imagen de un sitio, ese sitio recibe la consulta, como en cualquier página. Pega solo bloques que entiendas o de alguien en quien confíes.
- Caben 6 bloques y 30.000 caracteres entre todos, para que viajen a tus otros equipos con la sincronización del navegador.
