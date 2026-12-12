---
name: corregir-guion-presentacion
description: Use when reviewing, fixing or adapting an existing presentation script (guion, escaleta, esquema, notas de una charla, un guion en texto libre o en Word) so that it follows the motor's guion format and passes node tools/guion.mjs revisar, or when a guion fails to build into a deck.
compatibility: "Pensada para el motor Motopress: tools/guion.mjs (Node ≥ 22.13) o el servidor MCP «motor» (diapositiva_desde_spec con solo_html) para validar."
---

# Corregir un guion de presentación para el motor

Deja un guion listo para construir el deck: en el formato del motor, sin errores de `node tools/guion.mjs revisar` y con una idea por diapositiva. El formato y la elección de tipos están en la skill `escribir-guion-presentacion` (y su `assets/plantilla-guion.md`). Cuando el guion esté limpio, el deck se construye con la skill `crear-presentacion`.

**Lo que no se toca:** el contenido del autor. No cambies cifras, no inventes datos ni fuentes y no cambies el `id` de una diapositiva que ya está en un deck, porque el deck se actualiza por `id`. Si falta un dato, márcalo como «Datos de ejemplo» y dilo en el resumen.

## Flujo

1. **Comprueba el formato.** Mira si el guion ya está en el formato del motor: cabecera entre `---`, `# Sección`, `## id · tipo`, `Idea:` y un bloque `json`.
   - **Si lo está**, pasa al paso 2.
   - **Si no** (texto libre, viñetas, una tabla, un documento), conviértelo:
     1. La cabecera sale de lo que diga el texto: tema, público, duración. Lo que no conste, pregúntalo o déjalo indicado.
     2. Cada bloque o encabezado del original pasa a ser una `# Sección`.
     3. Cada idea pasa a ser una diapositiva. Escribe primero su `Idea:` y después elige el tipo con la tabla de `escribir-guion-presentacion`.
     4. Lo que el original dice en voz alta («aquí explico…») va a `Notas:`.
     5. En un guion numerado del tipo «3. «Título» (id, sección S). Hechos: … Animación: …»:
        - el título, el `id` y la sección pasan al encabezado y al JSON;
        - «Hechos» y «Animación» pasan a sus líneas;
        - «Se escribe con escribir_diapositiva» pasa a tipo `libre` o al tipo más cercano, con la pieza en `Animación:`;
        - los «Extras» del deck pasan a `extras:` en la cabecera.
2. **Revisión automática:** `node tools/guion.mjs revisar <guion.md>`. Corrige todos los `ERROR`, de arriba abajo. Los campos válidos de cada tipo los dan `node tools/guion.mjs campos` o `catalogo` con `parte="tipos"`.
3. **Revisión de contenido.** Esto no lo comprueba la herramienta; repásalo:
   - **Arco:** portada → problema o contexto → propuesta → evidencia → riesgos o pasos → cierre con la petición. ¿Responde al `objetivo` de la cabecera? Una sección que no lo sirve, sobra.
   - **Una idea por diapositiva:** si `Idea:` lleva un «y» que une dos cosas, divídela. Si dos diapositivas dicen lo mismo, júntalas.
   - **Forma:**
     - una lista de cifras pasa a `cifras` o `tabla`;
     - una serie en el tiempo, a `grafico` de líneas o columnas;
     - un «antes y después», a `problema`;
     - pasos en orden, a `proceso`.
   - **Títulos:** que digan la conclusión, en una línea (unos 28 caracteres; 24 en portada, separador y cierre).
   - **Datos:** cada cifra lleva su origen en `nota` («Fuente: …» o «Datos de ejemplo»). Las unidades van en `sufijo` o `unidad`, no dentro del número.
   - **Duración:** más o menos una diapositiva por minuto. Los avisos de `revisar` lo indican.
   - **Texto en pantalla:** frases cortas. Lo largo va a `Notas:`.
4. **Repite el paso 2** hasta que salga `0 errores`. Los avisos que mantengas, justifícalos en el resumen.
5. **Si el deck ya existe**, `node tools/guion.mjs construir <guion.md>` lo actualiza: sustituye cada diapositiva por `id` y las ordena como el guion. Las diapositivas que están en el deck pero no en el guion se listan y no se borran; bórralas con `borrar_diapositiva` solo si el usuario lo confirma.
6. **Resume** lo que cambiaste, por diapositiva, y lo que queda pendiente del autor: datos marcados como ejemplo y preguntas sin respuesta.

## Sin shell (solo el MCP)

Repasa a mano lo que comprueba `revisar`:

1. **Cabecera:**
   - lleva `titulo`;
   - `nombre` va en minúsculas y guiones;
   - `estilo` es uno de `catalogo` (rice, noche, suizo, aurora, cromo, arcilla, nube, termica, celula, matriz).
2. **Encabezados:** cada diapositiva va bajo una `# Sección` y su encabezado es `## id · tipo`, con un tipo existente y un `id` único.
3. **JSON de cada diapositiva:**
   - es válido: comillas dobles y sin coma final;
   - solo lleva campos del tipo;
   - los obligatorios están presentes;
   - los números van sin comillas;
   - los enums son los del esquema (`sentido`: `sube` o `baja`; estados de `checklist`).

Para validar de verdad, usa `diapositiva_desde_spec` con `solo_html: true` y la spec completa: devuelve el HTML o el error de validación, sin guardar nada.

## Errores de `revisar` y su arreglo

| Mensaje | Arreglo |
|---|---|
| `Encabezado «## …»: debe ser «## <id> · <tipo>»` | `## coste-hoy · cifra` |
| `Campo «x» no existe en «tipo»` | Usa uno de los campos válidos que lista el mensaje, o pasa el contenido a `Notas:` |
| `valor: … expected number, received string` | Sin comillas y con punto decimal, como propone la pista. La unidad va a `sufijo` |
| `delta.sentido: Invalid option` | `"sentido": "sube"` o `"baja"` |
| `items.N.estado: Invalid option` | `hecho`, `revisar`, `fallo`, `en curso` o `pendiente` |
| `titulo: Too big` / `Título de N caracteres` | Un titular más corto. El matiz va a `kicker` o al texto |
| `JSON inválido` | Comillas dobles en claves y textos, y sin coma tras el último elemento |
| `Diapositiva antes de cualquier sección` | Añade `# Inicio` antes de la portada |
| `Animación: data-… no existe en el motor` | Busca el nombre real en el catálogo (`catalogo`) o quita el efecto |
| `Cabecera: extra «…» no existe` | `katex`, `vc`, `d3-sankey`, `d3-cloud` o un `fx/<efecto>.js` que exista |
| `Diapositiva con datos sin «nota» de origen` | `"nota": "Fuente: …"` o `"Datos de ejemplo"` |
| `La primera diapositiva no es una portada` / `La última no es un cierre` | Añade `portada` y `cierre`, salvo que el usuario quiera otra cosa |
