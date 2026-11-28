# Fallo: el MCP crea los decks en el motor, no en el proyecto desde el que se trabaja

Estado: **corregido** el 28-nov-2026 (detectado el mismo día). Ver «Corrección» al final.

## Síntoma

Lanzas un agente con el MCP del motor desde otro proyecto para presentar ese proyecto. Por ejemplo,
`motopress inkling` en `~/uji/SJK001`. `crear_deck` crea el deck en `decks/` **de la raíz del motor**,
no en una carpeta `decks/` del proyecto donde se lanzó.

Es un problema porque el lanzador de Pi bloquea las escrituras fuera del proyecto de trabajo, para
que un modelo local no toque el motor ni otros proyectos. El agente ve que su deck vive en otro árbol,
intenta tocarlo con sus herramientas, choca con el bloqueo y pierde turnos. Además, las imágenes del
proyecto (`docs/img/…`) quedan fuera del árbol del deck y hay que adivinar rutas relativas largas.

## Evidencia (sesión de Pi del 28-nov)

Sesión: `~/.pi/agent/sessions/--home-jcrex-uji-SJK001--/2026-11-28T09-52-42-447Z_01a22192-….jsonl`.
Lanzada desde `/home/jcrex/uji/SJK001`, con el MCP apuntando a una copia del motor
(`~/Proyectos/modelo-llm-optimizado/trabajo/motopress-qwen`, la que usa el perfil Inkling).

- `crear_deck` creó `decks/demo-pi-1/index.html` en **la copia del motor**. En `~/uji/SJK001` no hay
  carpeta `decks/`.
- El modelo creyó que el deck estaba en `~/Proyectos/Motopress` e intentó escribir allí **cuatro
  veces**. Recibió «Bloqueado por el perfil: /home/jcrex/Proyectos/Motopress está protegido contra
  escritura. Trabaja solo en /home/jcrex/uji/SJK001…».
- Buscó el deck con `find` y no lo encontró. Llegó a razonar «Maybe MCP resolved relative to a
  different base».
- Para las imágenes del proyecto calculó rutas como `../../` desde un deck que no estaba dentro del
  proyecto.

## Causa

La carpeta de los decks está fijada a la raíz del motor (`ROOT`, de `tools/salida.mjs`):

| Lugar | Qué supone |
|---|---|
| `tools/mcp/deck.mjs`: `listarDecks()` (~l. 17), `crearDeck()` (~l. 103), `rutaDeck()`/`archivoDeck()` | `path.join(ROOT, 'decks', nombre)` |
| `tools/verificar.mjs:23` | sirve `decks/${deck}/` relativo a `ROOT` |
| `tools/revisar.mjs` y `tools/bundle.mjs` | un nombre de deck se resuelve en `decks/` de `ROOT` |
| `tools/servidor.mjs:17` | `servir({ root = ROOT })`: solo sirve el árbol del motor |
| `.claude/skills/crear-presentacion/plantilla.html` | enlaza el motor con rutas relativas fijas: `../../engine/engine.js`, `../../themes/tokens.css`, `../../themes/meta.js`… Solo funcionan si el deck está en `ROOT/decks/<nombre>/` |
| `tools/salida.mjs` | `output/` también se resuelve desde `ROOT`. `MOTOR_OUT` y `--out=` ya permiten cambiarlo |

Además, las respuestas de `crear_deck` dan rutas relativas al motor (`decks/x/index.html`). El
modelo no puede saber en qué árbol está el deck.

## Qué debe cumplir la corrección

1. **La carpeta de decks se puede configurar**: una variable `MOTOR_DECKS` (ruta absoluta) y/o
   `MOTOR_PROYECTO` (decks en `<proyecto>/decks/`, salida en `<proyecto>/output/`). Sin variable, el
   comportamiento es el de hoy (`ROOT/decks`), así que no se rompen el atlas, los decks existentes ni
   las evaluaciones. No conviene usar *roots* de MCP: en la especificación 2026-07-28 quedan obsoletos.
2. **Todas las herramientas usan esa carpeta**: `listar_decks`, `crear_deck`, `indice`,
   `leer_diapositiva`, `diapositiva_desde_spec`, `escribir_diapositiva`, `borrar_diapositiva`,
   `mover_diapositiva`, `revisar`, `capturar`, `verificar` y `empaquetar`, más las órdenes de `tools/`.
3. **Un deck fuera del motor encuentra el motor**, tanto al abrirlo como al servirlo, capturarlo y
   empaquetarlo. Hay tres opciones; la recomendada es la (a):
   - (a) Al crear el deck, `crearDeck` reescribe en la plantilla los `../../` por la ruta relativa
     real del deck a `ROOT`, calculada con `path.relative`. Después `servir`/`verificar` sirven el
     ancestro común del deck y del motor, limitado a la carpeta personal, como ya hace `empaquetar`.
     Así el deck también se abre directamente y `bundle` lo integra todo igual.
   - (b) Servir dos raíces, con el motor montado en un prefijo (`/motor/…`), y una plantilla con ese
     prefijo. Es más limpio para servir, pero el deck ya no se abre directamente.
   - (c) Copiar o enlazar el motor dentro del proyecto: es lo que más ensucia el proyecto ajeno.
4. **Las respuestas dan rutas absolutas** (o relativas al proyecto y diciéndolo): «Creado
   /home/…/SJK001/decks/x/index.html».
5. **`listar_decks` muestra solo los decks del proyecto activo**, no las demos del motor: menos ruido
   para el modelo.
6. **Las imágenes del proyecto se pueden referenciar** con rutas relativas desde el deck
   (`../../docs/img/…`). Estaría bien que `revisar` avisara de un `src` que no existe.
7. Documentarlo en `CLAUDE.md`/`AGENTS.md`, en la skill `crear-presentacion` y en las `instructions`
   del servidor MCP.

## Comprobación sugerida

- **Sin variable:** `crear_deck` en `decks/` del motor como hoy. `node tools/revisar.mjs <deck>` y
  `node tools/verificar.mjs <deck>` sobre un deck existente dan lo mismo que antes.
- **Con `MOTOR_PROYECTO=/tmp/proyecto-prueba`** (con una imagen en `docs/img/`):
  - `crear_deck` crea `/tmp/proyecto-prueba/decks/x/index.html`;
  - `diapositiva_desde_spec` con una imagen `../../docs/img/a.png` funciona;
  - `revisar` sale limpio;
  - `capturar` muestra la diapositiva con estilos y la imagen;
  - `verificar` no da errores de consola;
  - `empaquetar` deja `/tmp/proyecto-prueba/output/x.html`, que se abre sin el motor.
- `listar_decks` solo lista `x`.
- Las 18 herramientas siguen listándose igual, por ejemplo con `scripts/sonda_esquema.py` y
  `scripts/mcp_llamar.py` del proyecto vecino `~/Proyectos/modelo-llm-optimizado`.

## Otros avisos encontrados en la misma sesión (28-nov)

Salieron al revisar la sesión de Pi en `~/uji/SJK001`: 51 llamadas, 42 de ellas a la shell. No son el
fallo principal, pero hacen que el modelo explore en lugar de construir. Van por orden de impacto.

1. **No hay forma de llevar al deck los recursos del proyecto.** El modelo quería usar imágenes y
   vídeos de `docs/img/` y `*.mp4` del proyecto. Lo intentó creando `decks/demo-pi-1/img` y `video`
   con `mkdir`, que quedó bloqueado. Propuesta: una herramienta `importar_recurso` (copiar un archivo del
   proyecto a `<deck>/recursos/` y devolver la ruta relativa que hay que usar en el HTML), o documentar
   en la skill y en las `instructions` que se enlacen con ruta relativa una vez corregido el fallo
   principal. `revisar` debería avisar de un `src` que no existe.
2. **El marcado de portada y separador no está documentado para el modelo.** Hizo unas 15 búsquedas
   (`grep` de `cover-body`, `is-plain`, `divider-body` en `engine/engine.css`, `themes/styles.css` y
   `atlas/`) para averiguar cómo maquetar la portada. Esas clases solo tienen estilos en `atlas.css` y
   en el estilo `celula`. Propuesta:
   - decir en `catalogo` y en la skill que la portada y los separadores se crean con
     `diapositiva_desde_spec` (tipos `portada` y `separador`) y no con HTML propio;
   - si se escriben a mano, dar el marcado mínimo en el catálogo.
3. **El modelo no sabe qué motor usa el MCP.** El usuario le dijo «el motor de
   `~/Proyectos/Motopress/`», así que leyó ese árbol mientras el MCP servía una copia
   (`trabajo/motopress-qwen`). Hoy son iguales, pero si divergen el modelo leerá un marcado que el MCP
   no sirve. Propuesta: que las `instructions` del servidor o `catalogo` digan la raíz absoluta del
   motor en uso (`ROOT`) y la carpeta de decks activa.
4. **`listar_decks` mezcla decks ajenos.** Lista las demos del motor y decks de otras sesiones
   (`demo-opus55-1…3`, de otra sesión de Claude), que el modelo luego abre con `grep`. Está cubierto
   por el punto 5 de «Qué debe cumplir la corrección». Mientras tanto, conviene archivar o borrar los
   decks de prueba que no sean del motor.
5. **Borrar la única diapositiva deja el deck en error.** `borrar_diapositiva` del único `#planteamiento`
   devolvió «ERROR No hay ninguna `<section class="slide">`». Es correcto, pero el modelo lo toma como
   un fallo. Basta con que el aviso diga que el deck está vacío y que la siguiente diapositiva lo
   arregla.

## Coordinación con el proyecto vecino (no se cambia desde aquí)

Hecho el 28-nov en `~/Proyectos/modelo-llm-optimizado`: el lanzador protege como **solo lectura** el
motor de la copia que sirve el MCP. Es todo menos `decks/` y `output/`, con `MOTOR_PI_SOLO_LECTURA`
en `config/pi/motopress.ts`. El modelo puede leer el marcado, pero no cambiar `engine/`, `fx/`,
`themes/` ni `tools/` de la copia. Antes, ese motor no estaba protegido.

Cuando esté corregido, en `~/Proyectos/modelo-llm-optimizado` hay que:

- **En `scripts/pi-motopress.sh`**, exportar la variable con la carpeta desde la que se lanza
  (`MOTOR_PROYECTO="$PWD"`) para que la herede el MCP. Ahora mismo, con Inkling, el MCP corre desde
  la copia `trabajo/motopress-qwen`. La protección de `config/pi/motopress.ts` ya permite escribir en
  la carpeta de lanzamiento.
- **En las evaluaciones** (`evaluar.py`, `evaluar_arnes.py`), no exportarla: sus decks
  `zz-eval-*` siguen en la copia y el arnés los borra o archiva allí.
- **En `.pi/mcp.json` de este repositorio**, `cwd: "."` sigue valiendo para usar `pi` en la raíz del
  motor.

## Corrección (28-nov-2026)

Se ha seguido la opción (a).

| Archivo | Cambio |
|---|---|
| `tools/salida.mjs` | `MOTOR_PROYECTO` y `MOTOR_DECKS` → `DECKS` (carpeta activa), `ARBOL` (proyecto), `EXTERNO`. `outDir()` pasa a `<proyecto>/output` con `MOTOR_PROYECTO`. `raizServida()` devuelve la raíz común y los dos árboles permitidos. `mostrar()` da rutas relativas en el motor y absolutas fuera de él |
| `tools/servidor.mjs` | `servir({ root, permitidas })`: sirve la raíz común, pero solo los archivos del motor y del proyecto (403 fuera; ocultos y `.db` siguen en 404, mirados dentro de cada árbol). Sin variable sirve `ROOT` como antes |
| `tools/revisar.mjs` | `archivoDeck(nombre)` busca en `DECKS`. **Nuevo aviso:** `src`/`poster` locales de `img`, `video`, `source` y `audio` que no existen |
| `tools/verificar.mjs` | `urlDeck` calcula la ruta del deck respecto a la raíz servida |
| `tools/bundle.mjs` | Acepta el nombre del deck. Incrusta archivos del motor y del proyecto |
| `tools/mcp/deck.mjs` | `listarDecks`/`crearDeck` usan `DECKS`. `crearDeck` reescribe los `../../` de la plantilla (`src`/`href`) con `path.relative(deck, ROOT)` y devuelve la ruta absoluta. `borrarDiapositiva` de la última diapositiva ya no da error: avisa de que el deck queda vacío (aviso 5) |
| `tools/mcp/servidor.mjs` | Las `instructions` dicen el motor en uso, la carpeta de decks y cómo enlazar imágenes, y que portada y separadores van con `diapositiva_desde_spec` (avisos 2 y 3). `crear_deck` responde «Creado <ruta absoluta> (motor: …)». `empaquetar` admite carpetas del proyecto. **Sin variable, las 18 herramientas y sus esquemas son idénticos byte a byte** (comprobado con `tools/list` antes y después) |
| `CLAUDE.md`, `AGENTS.md`, `README.md`, skill `crear-presentacion` | Documentado |

Comprobado:
- **Sin variable:** `revisar` da lo mismo en todos los decks y en `atlas/original` y `atlas/completo`, y el aviso nuevo no da falsos positivos. `verificar motor-pruebas` sale sin hallazgos y `bundle` funciona.
- **Con `MOTOR_PROYECTO` (un proyecto en `/tmp`, con `docs/img/a.png`):**
  - `crear_deck` crea el deck en el proyecto, con ruta absoluta.
  - `diapositiva_desde_spec` con `../../docs/img/a.png` funciona.
  - `revisar` sale limpio y avisa de una imagen que no existe.
  - `capturar` y `verificar` muestran estilos e imagen sin errores de consola.
  - `empaquetar` deja `<proyecto>/output/x.html`, que se abre solo y sin el motor.
  - `listar_decks` solo da `x`.
  - El servidor niega `/etc/passwd` y `../.bashrc` (403) y oculta `.env` y `.mcp.json` (404).

No se ha hecho:
- **`importar_recurso`** (aviso 1): añadiría una herramienta 19 y cambiaría la lista que usan las evaluaciones. Se cubre con el enlace relativo y el aviso de `revisar`.
- **`MOTOR_URL` con decks externos:** el servidor externo tendría que servir la raíz común, no solo el motor.
- **Hecho en el proyecto vecino** (28-nov, `2383dc4`): `scripts/pi-motopress.sh` exporta `MOTOR_PROYECTO` con la carpeta de lanzamiento (no dentro del motor o de la copia, ni en la carpeta personal) y `config/pi/motopress.ts` la pasa en el `env` del MCP. Comprobado con un servidor falso.
