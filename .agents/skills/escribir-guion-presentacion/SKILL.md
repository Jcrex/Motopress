---
name: escribir-guion-presentacion
description: Use when writing the script, outline or storyboard of a presentation for the motor (guion, escaleta, estructura de la charla, «prepárame el guion», convertir notas, un documento o unos datos en diapositivas) before building the deck, so that every slide maps to a slide type of diapositiva_desde_spec and the deck can be built from it.
compatibility: "Pensada para el motor Motopress: tools/guion.mjs (Node ≥ 22.13) o el servidor MCP «motor» para validar y construir; sin ellos sigue sirviendo como guía de formato."
---

# Escribir un guion de presentación para el motor

Un guion del motor es un Markdown donde **cada diapositiva ya es una llamada a `diapositiva_desde_spec`**: un encabezado `## <id> · <tipo>`, una frase con su idea y un bloque JSON con los campos del tipo. Así se revisa antes de construir nada, y después se convierte en deck sin traducir a mano.

El guion es el primer paso de la skill `crear-presentacion`. Para revisar o arreglar un guion que ya existe, incluido uno en otro formato, usa `corregir-guion-presentacion`.

## Formato

````markdown
---
titulo: Robots en el almacén          # <title> del deck
nombre: robots-almacen                 # carpeta del deck: minúsculas y guiones
estilo: suizo                          # opcional: rice, noche, suizo, aurora, cromo, arcilla, nube, termica, celula, matriz
estilos: suizo, noche                  # opcional: los que se pueden elegir con la tecla S
publico: equipo de operaciones         # para quién es
objetivo: que aprueben el piloto       # qué deben pensar o hacer al acabar
duracion: 8                            # minutos
fuentes: informe Q3, ERP               # opcional: de dónde salen los hechos
extras: fx/arch.js                     # opcional: efectos o librerías que necesita el deck (katex, vc, d3-sankey, d3-cloud, fx/<efecto>.js)
---

# Problema                             ← sección: agrupa las diapositivas siguientes

## coste-hoy · cifra                   ← <id> · <tipo>
Idea: el tiempo perdido en desplazamientos es más de un tercio del turno.
Hechos: 38 % del turno andando (estudio de tiempos, marzo).   ← opcional: lo que debe aparecer y su fuente
Animación: `data-title-fx="rise"`                            ← opcional: efecto del motor
Notas: lo que se dice en voz alta (opcional).
```json
{ "titulo": "Un turno andando", "valor": 38, "sufijo": " %", "nota": "Datos de ejemplo" }
```
````

- **Cabecera:** `titulo` y `nombre` son obligatorios. `publico`, `objetivo` y `duracion` conviene ponerlos siempre, porque deciden todo lo demás.
- **`# Sección`:** de 3 a 5 por charla. Es el `data-section` y alimenta la agenda.
- **`## id · tipo`:** el `id` va en minúsculas y guiones, es único y no debe cambiar después: al reconstruir, el deck sustituye por `id`. Los tipos son `portada`, `separador`, `cierre`, `cifra`, `cifras`, `tarjetas`, `problema`, `proceso`, `comparacion`, `grafico`, `tabla`, `imagen`, `terminal`, `cita`, `checklist` y `libre`.
- **`Idea:`** es una sola frase. Si necesitas dos, son dos diapositivas.
- **`Hechos:`** (opcional): los datos concretos que la diapositiva debe mostrar, con su fuente. Quien construye el deck no tiene que volver a las fuentes: «el guion manda».
- **`Animación:`** (opcional): el efecto del motor, con su atributo entre comillas invertidas: `` `data-title-fx="pliega"` ``, `` `data-painter="grano"` ``, `` `data-fx="nnet"` ``. `revisar` comprueba que exista.
  - Al construir se aplican solos `data-title-fx` y, en portada, separador y cierre, `data-painter`.
  - El resto (piezas, demos) queda listado para hacerlo con `escribir_diapositiva`.
  - Si un campo del tipo ya lo cubre, úsalo en el JSON: `fondo` en portada, separador y cierre; `fx` en `libre`.
  - Sin efecto, no escribas la línea o escribe `Animación: ninguna`.
- **JSON:** solo los campos del tipo, sin `tipo`, `id` ni `seccion`, que salen del encabezado y de la sección. Los campos exactos de cada tipo los dan `node tools/guion.mjs campos` o la herramienta `catalogo` con `parte="tipos"`. No inventes campos: un campo que no existe es un error.

Tienes un guion completo y válido en [assets/plantilla-guion.md](assets/plantilla-guion.md). Cópialo y cámbialo. Los efectos disponibles (pintores, títulos, piezas, demos) están en el catálogo de la skill `crear-presentacion` (`references/catalogo.md`, o la herramienta `catalogo`).

## Flujo

1. **Reúne lo necesario.** Necesitas el público, el objetivo, la duración y el material (documentos, datos reales, imágenes). Pregunta solo lo que no puedas deducir. Si el material trae cifras, usa esas y di de dónde salen.
2. **Arco antes que diapositivas.** Escribe primero las secciones. Un arco que funciona casi siempre: portada → problema o contexto → propuesta o desarrollo → evidencia (cifras, gráfico, comparación) → riesgos o próximos pasos → cierre con la petición o la conclusión. Cuenta con una diapositiva por minuto, más o menos.
3. **Una idea por diapositiva.** Escribe la línea `Idea:` y después elige la forma que mejor la cuenta:

   | La idea es… | Tipo |
   |---|---|
   | un número que impresiona | `cifra` (con `delta` si cambia) |
   | 2–4 números del mismo nivel | `cifras` |
   | una evolución o una comparación de cantidades | `grafico` (barras, columnas, líneas, dispersión) |
   | datos exactos que se leen | `tabla` (8 filas como máximo) |
   | antes → después, dolor → remedio | `problema` |
   | pasos o fases en orden | `proceso` |
   | opciones frente a frente | `comparacion` (destaca la elegida) |
   | 2–4 conceptos paralelos | `tarjetas` |
   | estado de tareas o riesgos | `checklist` |
   | una foto, captura o diagrama ya hecho | `imagen` |
   | una orden y su salida | `terminal` |
   | una frase de otro | `cita` |
   | cambio de bloque | `separador` |
   | nada de lo anterior (piezas del catálogo) | `libre`, con HTML del catálogo de `crear-presentacion`, o el tipo más cercano y la pieza en `Animación:` |

   Prefiere siempre un número, una tabla o un gráfico a una lista de viñetas.
4. **Rellena el JSON.**
   - **Títulos:** de una línea, unos 28 caracteres (24 en portada, separador y cierre; 40 como máximo). Mejor un titular que dice la conclusión («Un turno andando») que un rótulo («Datos de desplazamiento»).
   - **Números:** van sin comillas y con punto decimal: `"valor": 1200`, no `"1.200"`. El formato lo pone el motor.
   - **Origen de los datos:** toda diapositiva con datos lleva una `nota` con su origen: «Fuente: …», o «Datos de ejemplo» si no vienen del usuario. No inventes datos sin marcarlos.
   - **`checklist`:** los estados son `hecho`, `revisar`, `fallo`, `en curso` y `pendiente`.
   - **`pasos: true`:** revela por partes (proceso, cifras, tarjetas, problema).
   - **`Notas:`:** lo que dirá el orador; no lo cargues en la diapositiva.
5. **Guárdalo** en `<carpeta de decks>/<nombre>/guion.md`: `decks/<nombre>/guion.md` en el motor, o `<proyecto>/decks/<nombre>/guion.md` con `MOTOR_PROYECTO`. Así queda junto al deck que genera.
6. **Revísalo** con `node tools/guion.mjs revisar <guion.md>` y corrige hasta que no queden `ERROR`. Revisa también cada aviso. Si no tienes shell, repasa la lista de `corregir-guion-presentacion`.
7. **Constrúyelo** con la skill `crear-presentacion`:
   - con shell: `node tools/guion.mjs construir <guion.md>`, que crea o actualiza el deck en el orden del guion, con los `extras` de la cabecera, y lista las animaciones que quedan por aplicar a mano;
   - con solo el MCP: `crear_deck` con `nombre`, `titulo` y `estilo` de la cabecera. Después, una llamada a `diapositiva_desde_spec` por diapositiva, en orden, con `spec` = `{ "tipo", "id", "seccion" }` + el JSON;
   - en los dos casos, sigue después el flujo de revisión de `crear-presentacion`: `revisar`, `capturar` y `empaquetar`.

## Errores frecuentes

| En el guion | Arreglo |
|---|---|
| `"valor": "38 %"` | `"valor": 38, "sufijo": " %"` |
| `"delta": { "direccion": "up" }` | `"delta": { "texto": "+4 %", "sentido": "sube" }` |
| `"estado": "ok"` | `hecho`, `revisar`, `fallo`, `en curso` o `pendiente` |
| `## Coste de hoy` | `## coste-hoy · cifra` |
| Cinco viñetas con ideas distintas | Cinco diapositivas, o `tarjetas` con las 3–4 que importan |
| Un gráfico sin `nota` | `"nota": "Fuente: ERP, enero–junio"` o `"Datos de ejemplo"` |
