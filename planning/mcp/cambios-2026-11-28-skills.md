# Cambios del 28-nov-2026 en el servidor MCP: SDK 2.x y skills dentro del MCP

Nota para ponerse al día sin leer nada más. El cambio se preparó y validó desde el proyecto vecino
`~/Proyectos/modelo-llm-optimizado`, que optimiza un modelo local como agente de este motor. Allí
está el estudio completo, en `planning/11-mcp-skills.md`.

## Qué cambió

Son cuatro archivos y no se ha tocado nada más del motor (decks, `fx/`, `engine/`, `themes/`, skills).

| Archivo | Cambio |
|---|---|
| `package.json` / `package-lock.json` | `@modelcontextprotocol/sdk` ^1.32.2 → **`@modelcontextprotocol/server` ^2.4.0**. `node_modules` pasa de 97 paquetes a 5. Hay que ejecutar `npm ci` después de traer el cambio |
| `tools/mcp/servidor.mjs` | Importaciones del SDK 2.x. Cada `inputSchema`/`argsSchema` pasa a ser `z.object({...})`, como exige el 2.x. **Las skills de `.claude/skills/` se publican por MCP** con la extensión oficial `io.modelcontextprotocol/skills` (SEP-2640), con `loadSkills(...).attach(server)`. Las `instructions` del servidor nombran las skills y `catalogo(parte="tipos")`. El prompt de crear presentación lee `skill://crear-presentacion/SKILL.md` |
| `tools/mcp/ficha.mjs` (nuevo) | Genera en cada arranque, desde el esquema zod, la **ficha de tipos**: los campos de cada tipo de `diapositiva_desde_spec` en unos 1.000 tokens. Ahora la devuelve `catalogo(parte="tipos")`. Es idéntica byte a byte a la `config/ficha-tipos.md` que antes se generaba fuera |

Lo que publica el servidor:
- `skill://crear-presentacion/SKILL.md` y sus archivos.
- `skill://portar-react-bits/SKILL.md` y `recetas.md`.
- `skills/list` y `skills/get`, con manifiesto SHA-256.
- Los recursos `motor://guia`, `motor://catalogo` y `motor://react-bits/recetas`, igual que antes.

Las 18 herramientas mantienen nombre, orden, descripción y anotaciones.

## Por qué

- **Un solo punto de verdad:** las skills se sirven desde las mismas carpetas que leen del disco Claude
  Code, OpenCode y Pi, y cualquier cliente MCP que implemente la extensión las descubre solo.
- **La línea estable del SDK** (2.x), con menos dependencias.
- **La ficha de tipos sale del servidor**, así que no hay una copia que mantener a mano.
- **No ahorra tokens hoy:** Pi ya cargaba las skills bajo demanda. Lo que pesa son los esquemas de las
  herramientas, sobre todo el `oneOf` de `spec` de `diapositiva_desde_spec`.

## Estado de los clientes (28-nov)

| Cliente | Extensión de skills | Cómo llega la skill |
|---|---|---|
| Claude Code | no consta | sigue leyendo `.claude/skills/` del disco, como siempre |
| Pi 1.6 | no | `--skill` desde el disco; también puede leer `skill://…` como recurso |
| OpenCode 2.3 | no | desde el disco; ve las `instructions` nuevas |

Por ahora nadie depende de la extensión, y todo funciona igual que antes.

## Validación

- **`git apply --check` y `npm ci`:** limpios contra `067799e`.
- **`sonda_skills.py`:** declara la extensión, `skills/list` da 2 skills y los 6 archivos coinciden en
  SHA-256. `skills/get` responde, y una skill inexistente da el error `-32602`. Se probó contra este
  repositorio y contra la copia de trabajo del proyecto vecino.
- **Herramientas:** las 18 responden igual que antes en `listar_decks`, `catalogo`, `crear_deck`,
  `diapositiva_desde_spec` (válida y rechazada), `revisar` y en la respuesta a una herramienta inexistente.
- **Con GPU y un modelo local** (Inkling 2 Mini en llama.cpp, que convierte el esquema en gramática):
  - `sonda_esquema` confirma que el modelo ve los campos dentro del `oneOf` de `spec`.
  - Las 23 tareas de `evaluar.py` salen 23/23.
  - La clase de llamada, repetida tres veces, sale 27/30.
  - La batería de agente por Pi sale 6/6, sin llamadas rechazadas.
  - El único fallo que queda es del modelo, no del parche: en `checklist` omite `spec.id` en el
    primer intento.
  - Detalle en la sección «Validación del parche de skills y del prompt v2» de
    `~/Proyectos/modelo-llm-optimizado/planning/10-inkling.md`.

## Riesgos y cosas a vigilar

- El esquema que se envía al modelo lleva ahora la cabecera `$schema` 2020-12, y las tuplas usan
  `prefixItems` en lugar de `items: [...]`. Los servidores que convierten el esquema en gramática
  (llama.cpp) pueden comportarse distinto que antes.
- `attach` de la extensión está marcado como experimental en el SDK 2.4: una versión menor podría
  cambiarlo. Fija la versión si da problemas.
- Cambia el texto de los errores de validación de argumentos, aunque una llamada rechazada sigue
  contando como rechazada.

## Revertir

```bash
cd ~/Proyectos/Motopress
git apply -R ~/Proyectos/modelo-llm-optimizado/planning/propuestas/motopress-mcp-skills.patch && npm ci
```

Si el cambio ya está en un commit, basta con `git revert <commit>` y `npm ci`.

## Pendiente

- Recortar el `oneOf` de `spec`: es el ahorro real de tokens (punto 6.1 de `planning/03` del proyecto
  vecino).
- `crear-presentacion/SKILL.md` mezcla el flujo con MCP y el flujo manual. Separarlos ayudaría a los
  modelos locales.
