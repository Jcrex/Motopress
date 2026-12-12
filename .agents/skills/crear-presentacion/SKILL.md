---
name: crear-presentacion
description: Use when creating, editing, extending or reviewing a slide deck (presentación, diapositivas, deck, transparencias) in this motor repository, including decks/<nombre>/index.html, new data-fx effects in fx/, charts with the user's data, or checking a deck before delivering it.
compatibility: "Necesita el repositorio Motopress (Node ≥ 22.13, npm ci) o su servidor MCP «motor»; Chromium de Playwright para capturar."
---

# Crear una presentación con el motor

Un deck es un `decks/<nombre>/index.html` que carga el motor por rutas relativas (`../../` dentro del motor). No hay compilación: se escribe HTML, se revisa con dos herramientas y se mira en capturas.

Hay dos caminos: **A** con las herramientas del servidor MCP `motor`, y **B** a mano. Si tienes las herramientas `crear_deck`, `diapositiva_desde_spec`… (`.mcp.json` lo registra en este repositorio), sigue A y no edites el HTML a mano. Las reglas del final valen para los dos.

## A · Con el servidor MCP

1. **Guion antes que nada**, con la skill `escribir-guion-presentacion` (y `corregir-guion-presentacion` para repasarlo o adaptar uno que ya exista). Con shell, `node tools/guion.mjs construir <guion.md>` hace los pasos 2 y 3. Una idea por diapositiva y, para cada una, un tipo de `diapositiva_desde_spec`: `portada`, `separador`, `cierre`, `cifra`, `cifras`, `tarjetas`, `problema`, `proceso`, `comparacion`, `grafico`, `tabla`, `imagen`, `terminal`, `cita`, `checklist` o `libre`. Los campos de cada tipo, con `catalogo` y `parte="tipos"`. Pregunta al usuario solo lo que no puedas deducir (estilo, carpeta de salida, datos reales).
2. **`crear_deck`** con `nombre`, `titulo` y `estilo`. Responde con la ruta absoluta del deck.
3. **`diapositiva_desde_spec`** por cada idea, en orden. Portada y separadores también van así, no con HTML propio. Lo que no cubren los tipos (piezas de [references/catalogo.md](references/catalogo.md), SVG con secuencia), con `escribir_diapositiva`. Cada escritura se revisa y no se guarda si añade errores: lee el mensaje, corrige y repite.
4. **`revisar`**: corrige los `ERROR` y mira cada aviso.
5. **`capturar`** cada diapositiva creada (devuelve la imagen) en claro y en oscuro. `verificar` recorre todo el deck en varios estilos.
6. **`empaquetar`** al final.

**Desde otro proyecto** (`MOTOR_PROYECTO`), el deck va a `<proyecto>/decks/<nombre>/`. Las imágenes del proyecto se enlazan con una ruta relativa desde la carpeta del deck (`../../docs/img/a.png`), y `revisar` avisa si no existen.

## B · A mano

1. **Guion antes que HTML**, como en A.
2. **Crea el deck** copiando [assets/plantilla.html](assets/plantilla.html) a `decks/<nombre>/index.html` y crea `decks/<nombre>/deck.css` (aunque esté vacío: la plantilla lo enlaza). Si el deck no va en `decks/` del motor, cambia los `../../` de la plantilla por la ruta relativa real hasta el motor.
3. **Escribe las diapositivas** con lo que hay en [references/catalogo.md](references/catalogo.md), en este orden de preferencia:
   1. HTML estático con bloques y piezas por clase (`cifra`, `etapas`, `checklist`, `bento`…).
   2. Datos numéricos: `<figure class="grafico">` (barras, columnas, líneas, dispersión) con el JSON dentro.
   3. SVG propio animado con `data-fx="secuencia"` y `data-seq`.
   4. `vc-plot` / `vc-heat` para curvas y = f(x) y matrices.
   5. Efecto nuevo (lee [references/efecto-nuevo.md](references/efecto-nuevo.md)).
4. **Revisión estática** (sin navegador, tarda menos de un segundo): `node tools/revisar.mjs <nombre>`. Corrige todos los `ERROR` y revisa cada `aviso`.
5. **Revisión visual:** `node tools/verificar.mjs <nombre> [estilo1,estilo2] [--paso=ultimo] [--solo=id1,id2]`. Levanta su propio servidor y busca Chromium en la caché de Playwright; `CHROMIUM_PATH` solo hace falta si no lo encuentra. Abre con Read varias capturas de `output/capturas/<nombre>/` (claro y oscuro) y busca títulos en dos líneas, texto cortado o pegado al borde y contraste pobre. `VERIF_REDUCED=1` captura el estado final de las animaciones.
6. **Entrega:** `node tools/bundle.mjs <nombre> [--out=<carpeta>]` crea un único HTML (CSS, JS e imágenes en línea; los vídeos siguen enlazados).

## Mejorar un deck existente

1. `indice` (o `node tools/revisar.mjs <nombre>`) para ver las diapositivas y sus problemas.
2. Para cada diapositiva, mira su forma (cifra, proceso, imagen, tarjetas, estado) y busca la pieza que la cuenta mejor en `references/catalogo.md`. La tabla «Equivalencias con react-bits» de ese archivo dice qué componente de react-bits ya es una pieza estable.
3. Sustituye la diapositiva con `escribir_diapositiva` (mismo `id`), o con `diapositiva_desde_spec` si un tipo la cubre.
4. `revisar` y `capturar` cada diapositiva cambiada, en claro y en oscuro.

Si piden un efecto «como el X de react-bits», consulta primero esa tabla o `rb_buscar`. Si ya está en el motor, úsalo; si es un «quizás» o no existe, ofrece portarlo con la skill `portar-react-bits`.

## Reglas que no comprueba ninguna herramienta

- Datos que no vengan del usuario: escribe «Datos de ejemplo» o «Datos sintéticos» en la diapositiva (`<p class="note">`).
- Estado con color siempre acompañado de una palabra («correcto», «vigilar», «fallo»).
- Cuerpo útil de unos 1664×630 px: si no cabe, divide en dos diapositivas en vez de encoger el texto.
- `render()` deja el estado final completo; `play()` solo anima.

`revisar.mjs` ya comprueba: atributos obligatorios, `id` duplicados, orden de los scripts, estilos, efectos, pintores, revelados y presets de título inexistentes, colores literales, texto por debajo de 22 px, títulos largos, listas con demasiados elementos, el JSON de los `.grafico`, imágenes o vídeos locales que no existen y piezas por pasos mal montadas: `reticula`, `mazo` y `paleta data-pasos` sin suficientes `data-step` (avisos).

## Errores frecuentes

| Síntoma | Causa |
|---|---|
| Un efecto de demo (`kpis`, `sankey`, `training`…) muestra datos que no son los del usuario | esos efectos traen sus datos dentro del JavaScript; usa uno genérico o escribe uno |
| `data-fx="vc"` sin estilos ni fórmulas | falta KaTeX o `../../fx/vc.css` (ver `references/catalogo.md`) |
| Un gráfico muestra «Gráfico sin datos válidos» | JSON mal formado o falta `fx/grafico.js`; `revisar.mjs` lo indica |
| Las capturas no muestran parte del contenido | los `data-step` empiezan ocultos; captura con `--paso=ultimo` |
| Cambiar `data-style` a mano no redibuja | el estilo se guarda en `localStorage` (`motor:style`); usa la tecla S o `verificar.mjs` |

## No tocar

`engine/`, `themes/tokens.css`, `themes/meta.js` (generados: para colores o fuentes, edita `themes/source.json` y ejecuta `node tools/build-themes.mjs --report`). `decks/` no se sube a git salvo `decks/motor-pruebas/`.
