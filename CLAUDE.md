# Instrucciones para Claude Code · motor de presentaciones

Este repositorio es un motor de diapositivas HTML/CSS/JS. Para crear, editar o revisar un deck, usa la skill `crear-presentacion`: tiene la plantilla (`assets/`), el catálogo completo de piezas y efectos (`references/`) y el flujo de revisión. Antes, el guion: la skill `escribir-guion-presentacion` lo escribe y `corregir-guion-presentacion` lo repasa o adapta; `node tools/guion.mjs revisar|construir <guion.md>` lo valida contra el esquema del MCP y lo convierte en deck.

Las skills viven en `.agents/skills/` (formato Agent Skills, carpeta común entre clientes), y el MCP las publica como `skill://<nombre>/…`. `.claude/skills` es solo un enlace a esa carpeta: crea y edita las skills en `.agents/skills/`, nunca dentro de `.claude/`. Si están disponibles las herramientas del servidor MCP `motor` (`.mcp.json`, código en `tools/mcp/`), úsalas para crear y editar decks. Resumen:

1. Crea `decks/<nombre>/index.html` copiando `.agents/skills/crear-presentacion/assets/plantilla.html` (o con la herramienta `crear_deck` del MCP): ya carga `fx/piezas.js` y `fx/grafico.js`, que `atlas/original/index.html` no usa (las rutas `../../` sirven igual). Elige estilo con `<html data-style="…">`: `rice`, `noche`, `suizo`, `aurora`, `cromo`, `arcilla`, `nube`, `termica`, `celula` o `matriz`. Limita y ordena los estilos del deck con `<script>window.MOTOR_PICK = [...]</script>` antes de `themes/meta.js`, y carga `fx/fondos.js` y `fx/piezas.js` después de `fx/sistema.js`.
2. Escribe una `<section class="slide">` por diapositiva, con `id`, `data-section` y `data-title`. Reutiliza los efectos de `fx/` con `data-fx`; si hace falta uno nuevo, créalo en `fx/` con `Motor.fx(nombre, { render, play, stop, step })` (`step(api, n)` avisa de cada `data-step`; `render()` dibuja el estado de `api.step`). Fondos de portada con `data-painter` (`grano`, `hilos`, `radar`, `topo`, `isolineas`, `escaner`, `velo`), entrada de título con `data-title-fx`, revelados con `data-reveal="auto"` gráficos con datos en el HTML con `<figure class="grafico">` (`fx/grafico.js`) y piezas por clase de `fx/piezas.js` (`cifra`, `etapas`, `checklist`, `agenda`, `reticula`, `bento`, `mazo`, `chispa`, `rayo`, `descifra`, `paleta`, `teclea`, `deposito`); antes de crear un efecto, mira si una pieza lo cubre (ver README).
3. Reglas de composición:
   - Lienzo 1920×1080; el cuerpo útil mide unos 1664×630 px bajo el título.
   - Título de una línea (unos 28 caracteres con el tamaño por defecto). Texto mínimo de 22 px.
   - Una idea por diapositiva: mejor tabla, gráfico, número grande o diagrama que viñetas.
   - Colores solo con tokens (`var(--accent)`, `api.tok('fg-2')`, `api.cats()`, `api.seq()`, `api.div()`), nunca literales.
   - Series categóricas en orden fijo `cat-1…cat-6`; magnitudes con `seq`; signo con `div`; estados con `ok`, `warn`, `err` y siempre con una palabra al lado; si el estado es texto, usa `ok-ink`, `warn-ink`, `err-ink` (y `accent-ink` para texto en color de acento).
   - El texto de los gráficos usa `fg`, `fg-2` o `fg-3`, no el color de la serie.
   - `render()` deja el estado final completo; `play()` solo anima. Respeta `api.reduced`.
   - Marca como «de ejemplo» o «sintéticos» los datos que no vengan del usuario.
4. Verifica: primero `node tools/revisar.mjs <nombre>` (revisión estática sin navegador: atributos, orden de scripts, efectos inexistentes, colores literales, tamaños). Después ejecuta `node tools/verificar.mjs <nombre> [estilo1,estilo2]` (levanta su propio servidor; `--paso=ultimo` revela los `data-step`, `--solo=id1,id2` limita las diapositivas). Hace capturas de todas las diapositivas en dos estilos (por defecto `suizo` y `noche`) y en claro y oscuro, e imprime errores de consola y elementos que se salen del lienzo. Abre varias capturas y revísalas. Si Chromium ya está instalado, pásalo con `CHROMIUM_PATH=/ruta/a/chrome`.
5. Para entregar un solo archivo: `node tools/bundle.mjs decks/<nombre>/index.html` (queda en `output/<nombre>.html`).

Todo lo que generan las herramientas va a la carpeta de salida: `output/` por defecto, con las presentaciones empaquetadas en la raíz y las capturas en `capturas/<nombre>/`. Para usar otra carpeta, añade `--out=<carpeta>` a la orden o define `MOTOR_OUT=<carpeta>`; la opción manda sobre la variable y las rutas relativas parten de la raíz del repositorio. Si el usuario indica una carpeta de salida, úsala con `--out=`.

**Decks en otro proyecto:** con `MOTOR_PROYECTO=<carpeta>` los decks van a `<carpeta>/decks/` y la salida a `<carpeta>/output/` (`MOTOR_DECKS=<carpeta>` cambia solo la de decks). Lo respetan el MCP (`crear_deck` reescribe en la plantilla las rutas `../../` hacia el motor y responde con rutas absolutas; `listar_decks` solo muestra los del proyecto) y las órdenes de `tools/`, que aceptan el nombre del deck. Las imágenes del proyecto se enlazan con una ruta relativa desde la carpeta del deck (`../../docs/img/a.png`); `revisar` avisa si no existen. Sin variable, todo sigue en `decks/` del motor.

Si cambias `tools/` o el MCP, ejecuta `npm test`. Las pruebas fijan `tools/list` en `test/fijos/herramientas.json`; si el cambio de herramientas es deliberado, regenera el fijo con `MOTOR_FIJAR=1 npm test`, porque las evaluaciones del proyecto vecino dependen de él. Invocación: skills `/escribir-guion-presentacion`, `/corregir-guion-presentacion`, `/crear-presentacion` y `/portar-react-bits`; prompts MCP `/mcp__motor__nueva-presentacion`, `/mcp__motor__escribir-guion`, `/mcp__motor__corregir-guion`, `/mcp__motor__mejorar-deck` y `/mcp__motor__portar-componente`.

Para cambiar colores o fuentes de un estilo, edita `themes/source.json` y ejecuta `node tools/build-themes.mjs --report`; no edites `themes/tokens.css` a mano.

**Novedades del servidor MCP (28-nov-2026):** SDK 2.x y skills publicadas por MCP. Para ponerte al día, lee `planning/mcp/cambios-2026-11-28-skills.md`. Protocolo: el servidor sirve la revisión 2026-07-28 (sin estado, `server/discover`, caché) y, en el mismo stdio, las de 2025 con `initialize`; detalle en `planning/mcp/cambios-2026-11-28-protocolo.md`. Skills de guion: `planning/mcp/cambios-2026-11-28-guiones.md`.

**Arnés Pi (28-nov-2026):** configuración en `.pi/` (MCP, compactación y reglas). Estudio y uso en `planning/mcp/pi-arnes-2026-11-28.md`.

**Fallo corregido (28-nov-2026):** el MCP creaba los decks en `decks/` del motor en vez de en el proyecto desde el que se trabaja; ahora se usa `MOTOR_PROYECTO` (ver arriba). Detalle en `planning/mcp/fallo-decks-fuera-del-proyecto.md`.
