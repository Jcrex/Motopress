#!/usr/bin/env node
// Servidor MCP del motor de presentaciones (stdio). Capa fina sobre tools/: revisar, verificar, bundle,
// más edición por diapositivas (tools/mcp/deck.mjs), tipos de diapositiva (tools/mcp/tipos.mjs) y skills (SEP-2640).
// Registro en Claude Code: .mcp.json en la raíz (ya incluido). A mano: node tools/mcp/servidor.mjs
// Nada se escribe en stdout salvo el protocolo: los avisos van a stderr.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { McpServer, ResourceTemplate, ResourceNotFoundError, SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { loadSkills } from '@modelcontextprotocol/server/ext/skills/node';
import { z } from 'zod';
import { ROOT, SKILLS, DECKS, EXTERNO, ARBOL, outDir, mostrar } from '../salida.mjs';
import { revisar } from '../revisar.mjs';
import { servir } from '../servidor.mjs';
import { abrirNavegador, nuevaPagina, capturar, verificar, urlDeck } from '../verificar.mjs';
import { listarDecks, leerDiapositiva, escribirDiapositiva, borrarDiapositiva, moverDiapositiva, crearDeck, rutaDeck } from './deck.mjs';
import { Spec, renderSpec, TIPOS } from './tipos.mjs';
import { fichaTipos } from './ficha.mjs';
import { rbBuscar, rbFicha, rbCodigo, rbTecnica, rbPreparar, recetas, experimentales } from './react-bits.mjs';

const SKILL = path.join(SKILLS, 'crear-presentacion');
const STYLES = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes/source.json'), 'utf8')).styles.map((s) => s.id);
const Estilo = z.enum(STYLES);
// Sin MOTOR_PROYECTO ni MOTOR_DECKS, las descripciones son las de siempre (los esquemas no cambian).
const Deck = z.string().describe(EXTERNO ? `Nombre del deck, una carpeta de ${DECKS} (p. ej. «roscon-2026»)` : 'Nombre del deck en decks/ (p. ej. «roscon-2026»)');

/* ---------- navegador y servidor perezosos, compartidos entre llamadas ---------- */
// Se guarda la promesa: dos llamadas a la vez comparten el mismo navegador en lugar de abrir dos.
let webP = null;
async function navegador() {
  if (webP) {
    const w = await webP.catch(() => null);
    if (w && w.browser.isConnected()) return w;
    if (w) { await w.browser.close().catch(() => {}); await w.srv.close().catch(() => {}); }
    webP = null;
  }
  webP = (async () => {
    const srv = await servir();
    try { return { srv, browser: await abrirNavegador() }; } catch (e) { await srv.close().catch(() => {}); throw e; }
  })();
  webP.catch(() => { webP = null; });
  return webP;
}
async function cerrar() {
  const p = webP; webP = null;
  const w = p && (await p.catch(() => null));
  if (w) { await w.browser.close().catch(() => {}); await w.srv.close().catch(() => {}); }
}
const salir = () => cerrar().finally(() => process.exit(0));
process.on('SIGINT', salir);
process.on('SIGTERM', salir);
process.stdin.on('end', salir); // el cliente se ha ido: no dejar Chromium ni el servidor HTTP vivos
process.stdin.on('close', salir);

/* ---------- respuestas ---------- */
const texto = (s) => ({ content: [{ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) }] });
const fallo = (e) => ({ isError: true, content: [{ type: 'text', text: e && e.message ? e.message : String(e) }] });
const seguro = (fn) => async (args) => { try { return await fn(args); } catch (e) { return fallo(e); } };
const lineas = (hs) => hs.map((h) => `${h.nivel === 'error' ? 'ERROR' : 'aviso'} ${h.where ? h.where + ' · ' : ''}${h.msg}`).join('\n') || 'sin hallazgos';

/* ---------- protocolo ----------
 * Revisión 2026-07-28 (sin estado: server/discover, _meta por petición, resultType, ttlMs/cacheScope) y, en el
 * mismo stdio, las de 2025 con initialize, para los clientes de hoy (Claude Code, Pi, opencode). serveStdio
 * decide la era con el primer mensaje y crea la instancia con crearServidor(); puede crear una de sondeo y
 * descartarla, así que todo el estado compartido (navegador, servidor HTTP, skills) vive fuera de la función. */
const MODERNA = '2026-07-28';
const VERSIONES = [MODERNA, ...SUPPORTED_PROTOCOL_VERSIONS.filter((v) => v !== MODERNA)];
// Caché (2026-07-28): las listas no cambian mientras vive el proceso; los recursos de archivos, poco.
// «private»: las descripciones pueden llevar rutas de esta máquina (MOTOR_PROYECTO).
const FIJO = { ttlMs: 5 * 60_000, cacheScope: 'private' };
const ARCHIVO = { ttlMs: 60_000, cacheScope: 'private' };
const skills = await loadSkills(SKILLS, { cacheHint: ARCHIVO });

function crearServidor() {
const server = new McpServer({
  name: 'motor-presentaciones', title: 'Motopress', version: '1.1.0',
  description: 'Motor de presentaciones HTML: guiones, decks por diapositivas, revisión, capturas y empaquetado.',
}, {
  supportedProtocolVersions: VERSIONES,
  cacheHints: { 'server/discover': FIJO, 'tools/list': FIJO, 'prompts/list': FIJO, 'resources/templates/list': FIJO },
  instructions: `Crea y revisa presentaciones HTML del motor. Motor en uso: ${ROOT}. Los decks se crean en ${DECKS}/<nombre>/index.html`
    + (EXTERNO ? ` (carpeta del proyecto ${ARBOL}; las herramientas devuelven rutas absolutas). Imágenes y vídeos del proyecto: enlázalos con una ruta relativa desde la carpeta del deck (p. ej. ${path.relative(path.join(DECKS, 'x'), ARBOL).split(path.sep).join('/') || '.'}/docs/img/a.png); revisar avisa si no existen.` : '.')
    + ` La portada y los separadores se hacen con diapositiva_desde_spec (tipos portada y separador), no con HTML propio. Skills (extensión io.modelcontextprotocol/skills; si tu cliente no las ha cargado, léelas como recurso): skill://escribir-guion-presentacion/SKILL.md (guion: una diapositiva = una spec), skill://corregir-guion-presentacion/SKILL.md (revisar o adaptar un guion), skill://crear-presentacion/SKILL.md (del guion al deck) y skill://portar-react-bits/SKILL.md (efectos nuevos). Orden: guion → corregir guion → deck. Campos de cada tipo: catalogo con parte="tipos". Flujo: crear_deck → diapositiva_desde_spec por cada idea (o escribir_diapositiva con HTML del catálogo) → revisar → capturar para mirar las diapositivas → empaquetar. Una idea por diapositiva, títulos de ~28 caracteres, datos inventados marcados como «Datos de ejemplo».`,
});

/* ---------- recursos ---------- */
server.registerResource('guia', 'motor://guia', { title: 'Guía para crear presentaciones', mimeType: 'text/markdown', cacheHint: ARCHIVO },
  async (uri) => ({ contents: [{ uri: uri.href, text: fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8') }] }));
server.registerResource('catalogo', 'motor://catalogo', { title: 'Catálogo de piezas, gráficos y efectos', mimeType: 'text/markdown', cacheHint: ARCHIVO },
  async (uri) => ({ contents: [{ uri: uri.href, text: fs.readFileSync(path.join(SKILL, 'references/catalogo.md'), 'utf8') }] }));

// Carácter de cada estilo (themes/source.json): para elegir estilo sin abrir el CSS.
server.registerResource('estilos', 'motor://estilos', { title: 'Estilos del motor', mimeType: 'text/markdown', cacheHint: ARCHIVO }, async (uri) => {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes/source.json'), 'utf8'));
  const md = src.styles.map((e) => `## ${e.id} · ${e.full || e.name}\n\n${e.mood || ''}\n\n- Armonía: ${e.harmony || '—'}\n- Fuentes: ${Object.values(e.fontNames || {}).filter((v, i, a) => a.indexOf(v) === i).join(', ') || '—'}\n- Movimiento: ${e.motion?.easeNote || e.motion?.dur || '—'}${e.refs?.length ? `\n- Referencias: ${e.refs.join('; ')}` : ''}`).join('\n\n');
  return { contents: [{ uri: uri.href, text: `# Estilos (data-style)\n\n${md}\n` }] };
});
// Índice de un deck como recurso: ahorra la llamada a indice en clientes que precargan recursos.
server.registerResource('deck', new ResourceTemplate('motor://deck/{nombre}', {
  list: async () => ({ resources: listarDecks().map((d) => ({ uri: `motor://deck/${d}`, name: d, mimeType: 'application/json' })) }),
  complete: { nombre: (v) => listarDecks().filter((d) => d.startsWith(v || '')) },
}), { title: 'Índice de un deck', mimeType: 'application/json' }, async (uri, { nombre }) => {
  // Recurso inexistente: -32602 con la URI (2026-07-28, SEP-2164).
  try { rutaDeck(nombre); } catch { throw new ResourceNotFoundError(uri.href, `Nombre de deck no válido: «${nombre}»`); }
  if (!listarDecks().includes(nombre)) throw new ResourceNotFoundError(uri.href, `No existe el deck «${nombre}»`);
  const r = revisar(nombre);
  return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify({ deck: r.deck, errores: r.errores, avisos: r.avisos, diapositivas: r.indice }, null, 2) }] };
});

/* ---------- herramientas ---------- */
server.registerTool('catalogo', {
  title: 'Catálogo del motor',
  description: 'Devuelve lo que se puede usar: tipos de diapositiva para diapositiva_desde_spec, estilos, efectos registrados y el catálogo de piezas y gráficos con su marcado.',
  inputSchema: z.object({ parte: z.enum(['todo', 'tipos', 'piezas']).default('todo').describe('tipos: solo los tipos de diapositiva con los campos de cada uno; piezas: solo el catálogo HTML') }),
  annotations: { readOnlyHint: true },
}, seguro(async ({ parte }) => {
  const code = fs.readdirSync(path.join(ROOT, 'fx')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(ROOT, 'fx', f), 'utf8')).join('\n');
  const fx = [...new Set([...code.matchAll(/Motor\.fx\(\s*'([^']+)'/g)].map((m) => m[1]))];
  const exp = experimentales();
  const tipos = `${fichaTipos()}\nTipos de diapositiva (diapositiva_desde_spec): ${TIPOS.join(', ')}.\nEstilos: ${STYLES.join(', ')}.\nEfectos data-fx registrados: ${fx.join(', ')}.`
    + (exp.length ? `\n\nExperimentales (ports de react-bits; solo para el Atlas Completo, no los uses en un deck hasta que pasen a estable):\n${exp.map((e) => `- ${e.archivo}: ${e.resumen}`).join('\n')}` : '');
  if (parte === 'tipos') return texto(tipos);
  const cat = fs.readFileSync(path.join(SKILL, 'references/catalogo.md'), 'utf8');
  return texto(parte === 'piezas' ? cat : `${tipos}\n\n${cat}`);
}));

server.registerTool('listar_decks', {
  title: 'Listar decks', description: EXTERNO ? `Lista los decks de ${DECKS}.` : 'Lista los decks de decks/.', inputSchema: z.object({}), annotations: { readOnlyHint: true },
}, seguro(async () => texto(listarDecks().join('\n'))));

server.registerTool('crear_deck', {
  title: 'Crear deck',
  description: `Crea ${EXTERNO ? DECKS : 'decks'}/<nombre>/index.html vacío desde la plantilla (motor, piezas, gráficos y notas ya cargados) y deck.css. Después añade diapositivas con diapositiva_desde_spec.`,
  inputSchema: z.object({
    nombre: z.string().regex(/^[a-z0-9][a-z0-9-]*$/).describe('Carpeta del deck: minúsculas y guiones'),
    titulo: z.string().describe('Título del documento (<title>)'),
    estilo: Estilo.default('suizo').describe('Estilo por defecto'),
    estilos: z.array(Estilo).optional().describe('Estilos que se pueden elegir con la tecla S, en orden'),
    extras: z.array(z.string()).optional().describe('Opcional: katex, vc (fórmulas y fx/vc.js), d3-sankey, d3-cloud o rutas fx/<efecto>.js (también fx/experimental/…, solo para pruebas)'),
  }),
}, seguro(async ({ nombre, titulo, estilo, estilos, extras }) => {
  const r = crearDeck({ nombre, titulo, estilo, estilos, extras: extras || [] });
  return texto(`Creado ${r.archivo} (motor: ${r.motor}). Para el resto de herramientas, deck: «${r.deck}».`);
}));

server.registerTool('indice', {
  title: 'Índice del deck', description: 'Diapositivas del deck en orden (id, sección, título, efecto, pasos) y número de errores y avisos.',
  inputSchema: z.object({ deck: Deck }), annotations: { readOnlyHint: true },
}, seguro(async ({ deck }) => { rutaDeck(deck); const r = revisar(deck); return texto({ deck: r.deck, errores: r.errores, avisos: r.avisos, diapositivas: r.indice }); }));

server.registerTool('leer_diapositiva', {
  title: 'Leer diapositiva', description: 'Devuelve el HTML de una <section class="slide"> por su id.',
  inputSchema: z.object({ deck: Deck, id: z.string() }), annotations: { readOnlyHint: true },
}, seguro(async ({ deck, id }) => texto(leerDiapositiva(deck, id))));

const Despues = z.string().optional().describe('id tras el que colocarla; sin él, una nueva va antes del cierre y una existente se sustituye en su sitio');
// Un rechazo (guardado: false) se marca como error del protocolo, no solo en el texto.
const informe = (r) => ({ ...(r.guardado === false ? { isError: true } : {}), ...texto(`${r.guardado === false ? 'NO GUARDADA' : 'Diapositiva #' + r.id + ' ' + r.accion}${r.motivo ? ': ' + r.motivo : ''}\n${lineas(r.hallazgos)}`) });

server.registerTool('diapositiva_desde_spec', {
  title: 'Diapositiva desde especificación',
  description: `Crea o sustituye una diapositiva a partir de datos estructurados, sin escribir HTML. Tipos: ${TIPOS.join(', ')}. Revisa el resultado y no guarda si añade errores. Con solo_html devuelve el HTML sin guardarlo.`,
  inputSchema: z.object({ deck: Deck, spec: Spec, despues_de: Despues, solo_html: z.boolean().optional() }),
}, seguro(async ({ deck, spec, despues_de, solo_html }) => {
  const { html } = renderSpec(spec);
  if (solo_html) return texto(html);
  return informe(escribirDiapositiva(deck, html, { despuesDe: despues_de }));
}));

server.registerTool('escribir_diapositiva', {
  title: 'Escribir diapositiva (HTML)',
  description: 'Crea o sustituye una diapositiva con HTML propio: exactamente una <section class="slide" id="…" data-section="…" data-title="…">. Para lo que los tipos no cubren (piezas, SVG con secuencia, vc-plot). Revisa y no guarda si añade errores salvo con forzar.',
  inputSchema: z.object({ deck: Deck, html: z.string(), despues_de: Despues, forzar: z.boolean().optional() }),
}, seguro(async ({ deck, html, despues_de, forzar }) => informe(escribirDiapositiva(deck, html, { despuesDe: despues_de, forzar }))));

server.registerTool('borrar_diapositiva', {
  title: 'Borrar diapositiva', description: 'Quita una diapositiva del deck.', inputSchema: z.object({ deck: Deck, id: z.string() }), annotations: { destructiveHint: true },
}, seguro(async ({ deck, id }) => informe(borrarDiapositiva(deck, id))));

server.registerTool('mover_diapositiva', {
  title: 'Mover diapositiva', description: 'Coloca una diapositiva justo después de otra.', inputSchema: z.object({ deck: Deck, id: z.string(), despues_de: z.string() }),
}, seguro(async ({ deck, id, despues_de }) => informe(moverDiapositiva(deck, id, despues_de))));

server.registerTool('revisar', {
  title: 'Revisar deck', description: 'Revisión estática, sin navegador: atributos, scripts, efectos, colores literales, tamaños, títulos largos y JSON de los gráficos.',
  inputSchema: z.object({ deck: Deck }), annotations: { readOnlyHint: true },
}, seguro(async ({ deck }) => { rutaDeck(deck); const r = revisar(deck); return texto(`${r.deck}: ${r.diapositivas} diapositivas, ${r.errores} errores, ${r.avisos} avisos\n${lineas(r.hallazgos)}`); }));

server.registerTool('capturar', {
  title: 'Capturar diapositiva',
  description: 'Devuelve la imagen de una diapositiva (960×540) en un estilo, modo y paso, con los elementos que se salen del lienzo y los errores de consola. Úsala para mirar cada diapositiva que crees.',
  inputSchema: z.object({
    deck: Deck, id: z.string(), estilo: Estilo.optional().describe('Por defecto, el del deck'), modo: z.enum(['light', 'dark']).default('light'),
    paso: z.string().default('ultimo').describe('primero, ultimo o un número de pasos revelados'),
  }),
  annotations: { readOnlyHint: true },
}, seguro(async ({ deck, id, estilo, modo, paso }) => {
  rutaDeck(deck);
  const { srv, browser } = await navegador();
  const p = await nuevaPagina(browser, { estilo, modo, escala: 0.5, reduced: true });
  try {
    const r = await capturar(p, srv.url + urlDeck(deck).ruta, id, { paso, reduced: true, formato: 'jpeg', espera: 1400 });
    const info = [`#${id} · ${estilo || 'estilo del deck'} · ${modo} · pasos ${r.pasos.mostrados}/${r.pasos.total}`,
      r.desbordes.length ? `Se salen del lienzo: ${r.desbordes.join(', ')}` : 'Nada se sale del lienzo.', ...r.errores].join('\n');
    return { content: [{ type: 'image', data: r.png.toString('base64'), mimeType: 'image/jpeg' }, { type: 'text', text: info }] };
  } finally { await p.close(); }
}));

server.registerTool('verificar', {
  title: 'Verificar deck',
  description: `Recorre todas las diapositivas en varios estilos y en claro y oscuro; guarda las capturas en ${EXTERNO ? mostrar(path.join(outDir([]), 'capturas')) : 'output/capturas'}/<deck>/ y devuelve los problemas, con la imagen de hasta 4 diapositivas afectadas.`,
  inputSchema: z.object({ deck: Deck, estilos: z.array(Estilo).default(['suizo', 'noche']), paso: z.string().default('ultimo') }),
  annotations: { readOnlyHint: false }, // escribe las capturas en output/capturas/
}, seguro(async ({ deck, estilos, paso }) => {
  rutaDeck(deck);
  const { srv, browser } = await navegador();
  const r = await verificar({ deck, estilos, paso, reduced: true, browser, url: srv.url });
  const content = [{ type: 'text', text: `${r.capturas.length} capturas en ${mostrar(r.dir)}\n${r.hallazgos.map((h) => `[${h.estilo}/${h.modo}] ${h.id}: ${h.msg}`).join('\n') || 'Sin errores ni desbordes.'}` }];
  const malos = [...new Set(r.hallazgos.filter((h) => h.tipo === 'desborde').map((h) => h.id))].slice(0, 4);
  for (const id of malos) {
    const p = await nuevaPagina(browser, { estilo: estilos[0], modo: 'light', escala: 0.5, reduced: true });
    try { const c = await capturar(p, srv.url + urlDeck(deck).ruta, id, { paso, reduced: true, formato: 'jpeg' }); content.push({ type: 'image', data: c.png.toString('base64'), mimeType: 'image/jpeg' }); } finally { await p.close(); }
  }
  return { content };
}));

const run = promisify(execFile);
server.registerTool('empaquetar', {
  title: 'Empaquetar deck', description: 'Genera un único HTML con el motor en línea (para enviar o abrir con doble clic).',
  inputSchema: z.object({ deck: Deck, carpeta: z.string().optional().describe(EXTERNO ? `Carpeta de salida dentro del proyecto, del motor o de la carpeta personal; por defecto ${mostrar(outDir([]))}` : 'Carpeta de salida dentro del repositorio o de la carpeta personal; por defecto output/') }),
}, seguro(async ({ deck, carpeta }) => {
  const f = rutaDeck(deck);
  let out = outDir();
  if (carpeta) {
    out = path.resolve(EXTERNO ? ARBOL : ROOT, carpeta);
    const dentro = (b) => out === b || out.startsWith(b + path.sep);
    const oculta = (b) => path.relative(b, out).split(path.sep).some((seg) => seg.startsWith('.') && seg !== '..');
    const ok = [ROOT, ARBOL, os.homedir()].some((b) => dentro(b) && !oculta(b));
    if (!ok) throw new Error(`Carpeta de salida no permitida: ${out} (debe estar en el motor, en el proyecto o en tu carpeta personal, y no en una carpeta oculta)`);
  }
  const { stdout } = await run(process.execPath, [path.join(ROOT, 'tools/bundle.mjs'), f, `--out=${out}`], { cwd: ROOT });
  return texto(stdout.trim());
}));

/* ---------- react-bits: consulta para portar componentes (tools/mcp/react-bits.mjs) ---------- */
server.registerTool('rb_buscar', {
  title: 'Buscar en react-bits',
  description: 'Busca componentes de react-bits (218) con su veredicto para el motor (implementar, quizas, descartar), coste y equivalente ya portado. Úsala antes de portar algo o cuando pidan un efecto «como el X de react-bits».',
  inputSchema: z.object({
    texto: z.string().optional().describe('En nombre, descripción, técnica o motivo'),
    categoria: z.enum(['Animations', 'Backgrounds', 'Components', 'Micro', 'TextAnimations']).optional(),
    veredicto: z.enum(['implementar', 'quizas', 'descartar']).optional(),
    tecnica: z.string().optional().describe('webgl, glsl, ogl, three, canvas2d, svg, motion, gsap, splittext, raton, scroll…'),
    estado: z.enum(['portado', 'quizas', 'libre']).optional().describe('portado: ya en el motor; quizas: pendiente en el Atlas; libre: sin relación'),
    limite: z.number().int().min(1).max(218).default(40),
  }),
  annotations: { readOnlyHint: true },
}, seguro(async (a) => texto(rbBuscar(a))));

server.registerTool('rb_ficha', {
  title: 'Ficha de un componente de react-bits',
  description: 'Props (tipo, valor por defecto, descripción), técnicas, shaders y uniforms, eventos, veredicto y motivo, estilos que encajan y qué hay ya en el motor (componente, archivo, diapositiva del Atlas).',
  inputSchema: z.object({ nombre: z.string().describe('Nombre en react-bits, p. ej. GlitchText') }),
  annotations: { readOnlyHint: true },
}, seguro(async ({ nombre }) => texto(rbFicha(nombre))));

server.registerTool('rb_codigo', {
  title: 'Código de un componente de react-bits',
  description: 'Devuelve solo la parte pedida del .jsx original, con números de línea: resumen (mapa del archivo), shaders, props, bucle (efectos con animación), eventos, css, uso o presets; o un rango desde/hasta (máx. 400 líneas).',
  inputSchema: z.object({
    nombre: z.string(), parte: z.enum(['resumen', 'shaders', 'props', 'bucle', 'eventos', 'css', 'uso', 'presets', 'todo']).default('resumen'),
    desde: z.number().int().min(1).optional(), hasta: z.number().int().min(1).optional(),
  }),
  annotations: { readOnlyHint: true },
}, seguro(async (a) => texto(rbCodigo(a))));

server.registerTool('rb_tecnica', {
  title: 'Receta para traducir una técnica de react-bits',
  description: 'Cómo se traduce al motor una técnica de react-bits (webgl, glsl, ogl, three, canvas2d, motion, gsap, svg, css-animacion, raton, raf, matter, webgpu) y ejemplos ya portados para comparar original y port.',
  inputSchema: z.object({ tecnica: z.string() }),
  annotations: { readOnlyHint: true },
}, seguro(async ({ tecnica }) => texto(rbTecnica(tecnica))));
server.registerTool('rb_preparar', {
  title: 'Preparar el port de un componente de react-bits',
  description: 'Escribe fx/experimental/<nombre>.js con la cabecera del contrato (origen, props → data-* o tokens, lo descartado), los shaders extraídos (pintor) y el esqueleto del destino. No sobrescribe sin forzar ni toca atlas.db.',
  inputSchema: z.object({
    nombre: z.string().describe('Nombre en react-bits'),
    destino: z.enum(['pintor', 'pieza', 'efecto', 'titulo']),
    id: z.string().optional().describe('id del componente del motor; por defecto, el «quizás» del Atlas que lo porta'),
    forzar: z.boolean().optional(),
  }),
}, seguro(async (a) => texto(rbPreparar(a))));
server.registerResource('recetas-react-bits', 'motor://react-bits/recetas', { title: 'Recetas para portar react-bits', mimeType: 'text/markdown', cacheHint: ARCHIVO },
  async (uri) => ({ contents: [{ uri: uri.href, text: recetas() }] }));

/* ---------- prompt ---------- */
server.registerPrompt('nueva-presentacion', {
  title: 'Nueva presentación',
  description: 'Guía para crear un deck completo sobre un tema.',
  argsSchema: z.object({ tema: z.string(), nombre: z.string().optional(), estilo: z.string().optional() }),
}, ({ tema, nombre, estilo }) => ({
  messages: [{ role: 'user', content: { type: 'text', text: `Crea una presentación con el motor sobre: ${tema}.
1. Lee la skill skill://crear-presentacion/SKILL.md (o el recurso motor://guia, que es el mismo texto) y llama a catalogo con parte="tipos".
2. Escribe el guion con la skill skill://escribir-guion-presentacion/SKILL.md: una idea por diapositiva, cada una con su tipo y el JSON de su spec. Repásalo con skill://corregir-guion-presentacion/SKILL.md.
3. crear_deck${nombre ? ` con nombre «${nombre}»` : ''}${estilo ? ` y estilo ${estilo}` : ''}.
4. diapositiva_desde_spec para cada diapositiva del guion, en orden: spec = { tipo, id, seccion } + su JSON. Títulos de ~28 caracteres; datos que no vengan del usuario, marcados como «Datos de ejemplo».
5. revisar y corregir; capturar las diapositivas en claro y en oscuro y arreglar lo que se vea mal.
6. empaquetar al final.` } }],
}));

server.registerPrompt('escribir-guion', {
  title: 'Escribir un guion',
  description: 'Guion de una presentación en el formato del motor: cada diapositiva es una spec de diapositiva_desde_spec.',
  argsSchema: z.object({ tema: z.string(), publico: z.string().optional(), duracion: z.string().optional().describe('minutos') }),
}, ({ tema, publico, duracion }) => ({
  messages: [{ role: 'user', content: { type: 'text', text: `Escribe el guion de una presentación sobre: ${tema}.${publico ? `\nPúblico: ${publico}.` : ''}${duracion ? `\nDuración: ${duracion} min.` : ''}
1. Lee la skill skill://escribir-guion-presentacion/SKILL.md y su plantilla skill://escribir-guion-presentacion/assets/plantilla-guion.md; llama a catalogo con parte="tipos" para los campos de cada tipo.
2. Escribe el arco (secciones) y después una diapositiva por idea: «## id · tipo», «Idea:», y el bloque json con los campos del tipo.
3. Datos que no vengan del usuario, con «nota»: «Datos de ejemplo». No construyas el deck todavía: entrega el guion.` } }],
}));

server.registerPrompt('corregir-guion', {
  title: 'Corregir un guion',
  description: 'Revisa o adapta un guion (también en texto libre) al formato del motor y deja una idea por diapositiva.',
  argsSchema: z.object({ guion: z.string().describe('Ruta del guion o su texto') }),
}, ({ guion }) => ({
  messages: [{ role: 'user', content: { type: 'text', text: `Corrige este guion para el motor:\n\n${guion}\n
1. Lee la skill skill://corregir-guion-presentacion/SKILL.md (y, para el formato, skill://escribir-guion-presentacion/SKILL.md).
2. Si no está en el formato del motor, conviértelo sin cambiar los datos del autor.
3. Valida cada diapositiva con diapositiva_desde_spec y solo_html: true (o con node tools/guion.mjs revisar si tienes shell) hasta que no haya errores.
4. Resume los cambios y lo que queda pendiente del autor.` } }],
}));

server.registerPrompt('mejorar-deck', {
  title: 'Mejorar un deck',
  description: 'Recorre un deck existente y cambia cada diapositiva por la pieza o el tipo que mejor la cuenta.',
  argsSchema: z.object({ deck: z.string() }),
}, ({ deck }) => ({
  messages: [{ role: 'user', content: { type: 'text', text: `Mejora el deck «${deck}» del motor sin cambiar su contenido.
1. indice del deck y revisar: anota errores y avisos.
2. Lee catalogo (parte="piezas"), incluida la tabla «Equivalencias con react-bits», y, si hace falta, rb_buscar con estado=portado.
3. Para cada diapositiva, mira su forma (cifra, proceso, imagen, tarjetas, estado, comparación) y elige la pieza o el tipo de diapositiva_desde_spec que mejor la cuenta. Una idea por diapositiva.
4. Sustituye con escribir_diapositiva (mismo id) o diapositiva_desde_spec. No inventes datos: los que no vengan del deck, marcados como «Datos de ejemplo».
5. revisar y capturar cada diapositiva cambiada, en claro y en oscuro; arregla lo que se vea mal.
6. Resume qué cambiaste y por qué.` } }],
}));

server.registerPrompt('portar-componente', {
  title: 'Portar un componente de react-bits',
  description: 'Flujo de la skill portar-react-bits para clientes sin skills: de la ficha al port experimental revisado.',
  argsSchema: z.object({ nombre: z.string().describe('Nombre en react-bits, p. ej. GlitchText') }),
}, ({ nombre }) => ({
  messages: [{ role: 'user', content: { type: 'text', text: `Porta «${nombre}» de react-bits al motor.
1. Lee la skill skill://portar-react-bits/SKILL.md (y su references/recetas.md, o el recurso motor://react-bits/recetas).
2. rb_ficha de «${nombre}»: veredicto, props, técnicas y qué hay ya en el motor. Si ya está portado o una pieza lo cubre (catalogo, tabla de equivalencias), dilo y para.
3. rb_codigo con parte="resumen" y después las partes que necesites (shaders, bucle, props); rb_tecnica para cada técnica.
4. rb_preparar con el destino adecuado (pintor, pieza, efecto o titulo): escribe fx/experimental/<nombre>.js con el contrato y el esqueleto.
5. Completa los TODO: colores solo con tokens (api.tok), render() deja el estado final y play() solo anima, y respeta api.reduced.
6. Pruébalo en el Atlas Completo (atlas/completo) con revisar y capturar en los estilos que encajan; no lo uses en decks hasta que pase a estable.` } }],
}));

/* ---------- skills (SEP-2640): .agents/skills servidas como skill://<nombre>/… ---------- */
// Un solo punto de verdad: .agents/skills, la carpeta común de Agent Skills (Pi, OpenCode y otros la leen
// del disco; Claude Code, por el enlace .claude/skills).
// Un cliente con la extensión las lista con skills/list; cualquier otro las lee con resources/read.
skills.attach(server);
return server;
}

serveStdio(() => crearServidor());
console.error('[motor-mcp] listo');
