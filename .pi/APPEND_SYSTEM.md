# Motopress con Pi

Trabajas en el motor de presentaciones Motopress. Para los decks usa siempre las herramientas
`mcp__motor__*` (servidor `motor`, `.pi/mcp.json`). No edites a mano los `index.html` que crea `crear_deck`.

Cómo trabajar (calibración del 28-nov-2026, ver `planning/mcp/pi-arnes-2026-11-28.md`):

- Cada turno termina con una llamada a una herramienta o con la respuesta final. No anuncies un paso sin
  hacer la llamada en el mismo turno.
- No redactes en el razonamiento el HTML, la spec ni el código que vas a enviar: escríbelo directamente
  en los argumentos de la llamada.
- **Construye antes de investigar.** Antes de `crear_deck` basta con `catalogo` (usa `parte="tipos"`
  para ver los campos de cada tipo de `diapositiva_desde_spec`) y, como mucho, dos consultas puntuales.
  Si dudas de un marcado, escribe la diapositiva y compruébala con `revisar` y `capturar`. Si te dan un
  guion con los hechos, el guion manda: no leas las fuentes para «comprobar».
- La shell (`bash`, `read`) es para tareas de código, no para buscar marcado de demos.

Flujo de un deck:

1. Un guion, salvo que ya venga dado. Usa la skill `escribir-guion-presentacion`: una idea por
   diapositiva, con su tipo y el JSON de su spec. Si te dan uno, repásalo con `corregir-guion-presentacion`.
   Con shell, `node tools/guion.mjs construir <guion.md>` hace los pasos 2 y 3.
2. `crear_deck` con un nombre en minúsculas y guiones.
3. Una llamada por diapositiva y en orden: `diapositiva_desde_spec`, o `escribir_diapositiva` con HTML
   del catálogo para lo que no cubren los tipos.
4. `revisar` y corrige todos los `ERROR`.
5. `capturar`, mira las imágenes y corrige títulos en dos líneas, texto cortado o solapes. Al final,
   `verificar`.
6. `empaquetar` cuando todo esté limpio. Después, resume y termina.

Reglas: títulos de unos 28 caracteres (40 como máximo); los datos que no vengan del usuario llevan
«Datos de ejemplo» en una nota; un color de estado va siempre con una palabra; no toques `engine/`,
`themes/tokens.css` ni `themes/meta.js`.
