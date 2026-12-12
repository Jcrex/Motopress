# Cambios del 28-nov-2026: el MCP a la revisión 2026-07-28

La especificación vigente de MCP es la **2026-07-28**, la primera revisión «moderna» y con cambios incompatibles:
- sin estado: no hay `initialize` y cada petición lleva su versión y sus capacidades en `_meta`;
- `server/discover` es obligatorio;
- todos los resultados llevan `resultType`;
- `ttlMs` y `cacheScope` son obligatorios en las listas, en `resources/read` y en `server/discover`;
- las tareas pasan a ser una extensión;
- MRTR sustituye a las peticiones del servidor al cliente;
- Roots, Sampling y Logging quedan obsoletos.

El SDK que usamos (`@modelcontextprotocol/server` 2.4.0, la última versión publicada) ya lo implementa, pero solo si el servidor lo activa.

## Qué cambió en `tools/mcp/servidor.mjs`

| Requisito de 2026-07-28 | Cómo queda |
|---|---|
| Servir las dos eras | `serveStdio(crearServidor)`: el primer mensaje decide la era. Con `initialize`, 2025-11-25 (Claude Code, Pi, opencode y las evaluaciones del proyecto vecino, como hasta ahora); con `_meta` de 2026-07-28, la era moderna. `supportedProtocolVersions` = 2026-07-28 + las del SDK |
| `server/discover` (MUST) | Responde con `supportedVersions`, las capacidades (tools, resources, prompts, completions y extensions), las `instructions` y `serverInfo` en `_meta` |
| `resultType` en todos los resultados | Lo pone el SDK |
| `ttlMs` y `cacheScope` | `cacheHints`: 5 min para `server/discover`, `tools/list`, `prompts/list` y `resources/templates/list`, porque no cambian mientras vive el proceso. 1 min para los recursos de archivo (`guia`, `catalogo`, `estilos`, `recetas`) y las skills. `resources/list` queda en 0 porque los decks cambian. Todos son `private`, porque las descripciones pueden llevar rutas de esta máquina |
| Recurso inexistente: -32602 (SEP-2164) | `motor://deck/<nombre>` lanza `ResourceNotFoundError` |
| `serverInfo` | `title: "Motopress"`, `description` y versión 1.1.0 |
| Errores de validación de entrada como error de herramienta | Ya lo hacía el SDK: `isError: true`, que el modelo puede leer |
| Orden determinista de `tools/list` (SHOULD) | Ya lo era; lo fija `test/fijos/herramientas.json` |
| Skills (SEP-2640) | El mismo catálogo se adjunta a cada instancia; declara `directoryRead: true` |
| Logging obsoleto: usar stderr | Ya era así: el servidor solo escribe el protocolo en stdout |

**La lista de herramientas no cambia** y es idéntica en las dos eras (lo comprueba `npm test`).

## Pruebas
`npm test` pasa 20 de 20. Las pruebas del MCP cubren:
- la era de `initialize`: el fijo de herramientas, recursos, skills y prompts;
- la era 2026-07-28: `server/discover`, `resultType`, caché, `serverInfo`, -32602, error de validación como `isError` y la misma lista de herramientas que el fijo.

## No implementado (opcional en la especificación)
- **Extensión de tareas (`io.modelcontextprotocol/tasks`, SEP-2663)**: encajaría con `verificar`, que tarda minutos, pero solo se puede devolver una tarea a clientes que la declaren y hoy ninguno de los nuestros lo hace.
- **`outputSchema` y `structuredContent`**: son opcionales y cambiarían `tools/list`, con más tokens para los modelos locales.
- **MRTR y elicitation** (por ejemplo, confirmar `borrar_diapositiva`): ninguno de nuestros clientes lo usa todavía.
- **Streamable HTTP, cabeceras `Mcp-Method`/`Mcp-Name` y Server Cards (SEP-2127)**: son solo para servidores HTTP; este es stdio.
- **`subscriptions/listen`**: no publicamos cambios de listas.

## Riesgos
- Un cliente moderno no hace `initialize`. Si alguno envía `_meta` de 2026-07-28 de forma incompleta, `serveStdio` responde con un error de envoltura en lugar de caer a la era antigua.
- `serveStdio` puede crear una instancia de sondeo y descartarla. Por eso el navegador, el servidor HTTP y las skills son de módulo, no de instancia.
- `SkillsExtension.attach` sigue marcado como experimental en el SDK 2.4.
