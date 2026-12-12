# Cambios del 28-nov-2026: skills de guion y skills en `.agents/skills`

## Qué cambió

### Skills en la carpeta estándar
Las skills viven ahora en `.agents/skills/<nombre>/`, en el formato de la especificación Agent Skills (agentskills.io):
- `SKILL.md` con `name`, que coincide con la carpeta, `description` y `compatibility`;
- `references/` para la documentación que se lee bajo demanda;
- `assets/` para plantillas.

`.agents/skills/` es la carpeta común entre clientes que propone la guía de clientes de Agent Skills. `.claude/skills` queda como **un solo enlace** a `../.agents/skills`, porque Claude Code solo lee `.claude/`. No se guarda nada más en `.claude/`.

| Antes | Ahora |
|---|---|
| `.claude/skills/crear-presentacion/plantilla.html` | `.agents/skills/crear-presentacion/assets/plantilla.html` |
| `.claude/skills/crear-presentacion/catalogo.md` | `.agents/skills/crear-presentacion/references/catalogo.md` |
| `.claude/skills/crear-presentacion/efecto-nuevo.md` | `.agents/skills/crear-presentacion/references/efecto-nuevo.md` |
| `.claude/skills/portar-react-bits/recetas.md` | `.agents/skills/portar-react-bits/references/recetas.md` |

- **El código** usa una sola constante, `SKILLS` de `tools/salida.mjs`. La comparten `deck.mjs` (plantilla), `react-bits.mjs` (recetas) y `servidor.mjs` (catálogo, guía y `loadSkills`).
- **El MCP** publica las cuatro skills con la extensión `io.modelcontextprotocol/skills` (SEP-2640, final): `skill://<nombre>/SKILL.md`, más `references/…` y `assets/…` en el manifiesto.
- **`tools/list` no cambia**: está fijado en `test/fijos/herramientas.json`.

### Skills nuevas
- **`escribir-guion-presentacion`:** el guion en Markdown.
  - La cabecera lleva `titulo`, `nombre`, `estilo`, `estilos`, `publico`, `objetivo`, `duracion`, `fuentes` y `extras`.
  - Cada `# Sección` agrupa diapositivas.
  - Cada diapositiva es `## id · tipo`, con `Idea:`, `Hechos:`, `Animación:` y `Notas:`, más un bloque `json` que es la spec de `diapositiva_desde_spec` sin `tipo`, `id` ni `seccion`.
  - Trae una plantilla válida en `assets/plantilla-guion.md`.
- **`corregir-guion-presentacion`:** repasa un guion o convierte uno en otro formato (texto libre, Word, o los guiones numerados de las entregas del proyecto vecino). Incluye una tabla de mensajes de error y su arreglo, y el repaso para clientes sin shell (`diapositiva_desde_spec` con `solo_html`).
- **Conexiones entre skills:**
  - `crear-presentacion` empieza por las de guion;
  - las instrucciones del MCP nombran las cuatro y su orden;
  - `nueva-presentacion` pasa por el guion;
  - hay prompts nuevos: `escribir-guion` y `corregir-guion`;
  - `.pi/APPEND_SYSTEM.md` las cita.

### `tools/guion.mjs`
- **`revisar <guion.md>`** valida el guion contra el **mismo esquema zod** que el MCP:
  - campos que no existen en el tipo, con la lista de los válidos;
  - números entre comillas, con una pista que entiende «1.200 €» → 1200;
  - enums, encabezados, `id` repetidos, secciones, cabecera, estilos y extras;
  - efectos de `Animación:` que no existen (`data-fx`, `data-painter`, `data-title-fx`, `data-reveal`);
  - títulos largos, datos sin origen, imágenes que faltan, portada y cierre, y duración frente al número de diapositivas.
- **`construir <guion.md>`** crea o actualiza el deck:
  - sustituye por `id` y deja las diapositivas en el orden del guion;
  - aplica los `extras`;
  - aplica `data-title-fx` y, en portada, separador y cierre, `data-painter`;
  - lista las animaciones que quedan por aplicar a mano y las diapositivas que sobran, sin borrarlas;
  - si el guion tiene errores, no escribe nada.
- **`campos`** imprime la ficha de tipos, que es la misma que `catalogo(parte="tipos")`.
- No es una herramienta MCP, para no cambiar `tools/list` de las evaluaciones. Sin shell, el MCP valida diapositiva a diapositiva con `solo_html`.

## Pruebas
`npm test` pasa 19 de 19. `test/guion.test.mjs` comprueba que la plantilla de la skill no da errores ni avisos, la lectura del formato, los errores típicos de un modelo, que construir es idempotente y aplica las animaciones, y que un guion con errores no construye nada. La prueba del MCP comprueba las cuatro skills con sus archivos y los cinco prompts.

## Proyecto vecino (no se cambia desde aquí)
- `scripts/pi-motopress.sh` carga `--skill "$motor/.claude/skills/crear-presentacion"` y `portar-react-bits`. Sigue funcionando por el enlace, pero conviene:
  - pasar a `$motor/.agents/skills/…`;
  - añadir `--skill …/escribir-guion-presentacion` y `--skill …/corregir-guion-presentacion`.
- La copia `trabajo/motopress-qwen` necesita sincronizarse para tener las skills nuevas y `tools/guion.mjs`.
