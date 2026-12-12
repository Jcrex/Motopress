// Guiones de presentación compatibles con el motor: leer, revisar y construir el deck.
// Formato (lo explican las skills escribir-guion-presentacion y corregir-guion-presentacion):
//
//   ---                                  cabecera: titulo y nombre obligatorios; estilo, estilos,
//   titulo: Robots en el almacén         publico, objetivo, duracion (minutos), fuentes y extras opcionales
//   nombre: robots-almacen
//   ---
//   # Inicio                             sección (data-section de las diapositivas que siguen)
//   ## portada · portada                 diapositiva: <id> · <tipo de diapositiva_desde_spec>
//   Idea: presentar el piloto.           una frase: la única idea de la diapositiva
//   Hechos: datos que deben aparecer.    opcional: los hechos y su fuente (para quien construye)
//   Animación: `data-title-fx="pliega"`  opcional: efecto del motor; se comprueba que exista
//   Notas: lo que se dice en voz alta.   opcional: notas del orador (si el JSON no trae «notas»)
//   ```json
//   { "titulo": "Robots en el almacén", "lead": "Piloto 2027" }
//   ```                                  campos del tipo, sin tipo, id ni seccion (salen del guion)
//
// Uso: node tools/guion.mjs revisar <guion.md> [--json]
//      node tools/guion.mjs construir <guion.md> [--deck=<nombre>]
//      node tools/guion.mjs campos          (campos de cada tipo: la ficha de catalogo parte="tipos")
// El guion suele vivir en <carpeta de decks>/<nombre>/guion.md, junto al deck que genera.
// revisar sale con 1 si hay errores; construir no escribe nada si el guion tiene errores.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, DECKS, mostrar, positional } from './salida.mjs';
import { Spec, renderSpec } from './mcp/tipos.mjs';

const STYLES = JSON.parse(fs.readFileSync(path.join(ROOT, 'themes/source.json'), 'utf8')).styles.map((s) => s.id);
const NOMBRE = /^[a-z0-9][a-z0-9-]{0,60}$/;
// Campos de cada tipo, desde el mismo esquema que usa el MCP.
export const CAMPOS = Object.fromEntries(Spec.options.map((o) => [o.shape.tipo.value, Object.keys(o.shape).filter((k) => !['tipo', 'id', 'seccion'].includes(k))]));
const TIPOS = Object.keys(CAMPOS);
// Efectos que registra el motor (fx/ y fx/experimental/), para comprobar las líneas «Animación:».
function efectos() {
  const leer = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(d, f), 'utf8')) : []);
  const code = [...leer(path.join(ROOT, 'fx')), ...leer(path.join(ROOT, 'fx/experimental'))].join('\n');
  return {
    'data-fx': new Set([...code.matchAll(/Motor\.fx\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1])),
    'data-painter': new Set(['none', ...STYLES, ...[...code.matchAll(/\b(?:P|painters)(?:\.([a-z][\w-]*)|\[['"]([^'"]+)['"]\])\s*=[^=]/g)].map((m) => m[1] || m[2])]),
    'data-title-fx': new Set(['auto', 'none', ...[...code.matchAll(/titleFx\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1])]),
    'data-reveal': new Set(['auto', 'none', 'fade', 'wipe', 'wipe-x', 'focus', 'develop', 'mist', 'pixel', 'tilt']),
  };
}
const EXTRAS_CDN = ['katex', 'vc', 'd3-sankey', 'd3-cloud'];
const listaCab = (v) => (v ? v.replace(/^\[|\]$/g, '').split(/[,\s]+/).map((x) => x.replace(/^["']|["']$/g, '')).filter(Boolean) : []);
const XL = new Set(['portada', 'separador', 'cierre']);
const DATOS = new Set(['cifra', 'cifras', 'grafico', 'tabla']);

// Texto → { cabecera, diapositivas: [{ id, tipo, seccion, idea, notas, campos, linea }], problemas }.
export function leerGuion(texto) {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n');
  const problemas = [];
  const mal = (msg, linea, nivel = 'error') => problemas.push({ nivel, msg, where: `línea ${linea}` });
  const cabecera = {};
  let i = 0;
  if (lineas[0]?.trim() === '---') {
    for (i = 1; i < lineas.length && lineas[i].trim() !== '---'; i++) {
      const m = lineas[i].match(/^\s*([a-záéíóúñ_]+)\s*:\s*(.*?)\s*$/i);
      if (m) cabecera[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, '');
      else if (lineas[i].trim()) mal(`Cabecera: no entiendo «${lineas[i].trim()}» (formato «clave: valor»)`, i + 1);
    }
    if (i >= lineas.length) { mal('La cabecera empieza con «---» y no se cierra', 1); i = 0; } else i++;
  } else mal('Falta la cabecera entre «---» (titulo, nombre…)', 1);

  const diapositivas = [];
  let seccion = null, actual = null, enJson = false, json = [], jsonLinea = 0, campo = null;
  const cerrar = () => {
    if (!actual) return;
    if (enJson) mal('Bloque ```json sin cerrar', jsonLinea);
    diapositivas.push(actual);
  };
  for (; i < lineas.length; i++) {
    const l = lineas[i], n = i + 1;
    if (enJson) {
      if (/^\s*```\s*$/.test(l)) {
        enJson = false;
        try {
          const v = JSON.parse(json.join('\n'));
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('debe ser un objeto { … }');
          if (actual.campos) mal('La diapositiva tiene dos bloques ```json: junta los campos en uno', jsonLinea);
          actual.campos = v;
        } catch (e) { mal(`JSON inválido: ${e.message}`, jsonLinea); actual.campos = actual.campos || {}; actual.jsonRoto = true; }
      } else json.push(l);
      continue;
    }
    let m;
    if ((m = l.match(/^#\s+(.+?)\s*$/))) { cerrar(); actual = null; seccion = m[1]; campo = null; continue; }
    if ((m = l.match(/^##\s+(.+?)\s*$/))) {
      cerrar(); campo = null;
      const h = m[1].match(/^([a-z0-9][a-z0-9-]*)\s*[·|]\s*([a-z]+)$/);
      actual = { id: h ? h[1] : null, tipo: h ? h[2] : null, seccion, idea: '', notas: '', hechos: '', animacion: '', campos: null, linea: n };
      if (!h) mal(`Encabezado «## ${m[1]}»: debe ser «## <id> · <tipo>» (id en minúsculas y guiones)`, n);
      continue;
    }
    if (/^###/.test(l)) { mal('Solo se usan «#» (sección) y «##» (diapositiva)', n, 'aviso'); continue; }
    if (!actual) { if (l.trim() && !/^\s*(<!--|>)/.test(l)) mal('Texto fuera de una diapositiva: se ignora', n, 'aviso'); continue; }
    if (/^\s*```(?:json)?\s*$/.test(l)) { enJson = true; json = []; jsonLinea = n; campo = null; continue; }
    if ((m = l.match(/^\s*(?:>\s*)?(idea|notas|hechos|animaci[oó]n)\s*:\s*(.*)$/i))) { campo = m[1].toLowerCase().replace('ó', 'o'); actual[campo] = m[2].trim(); continue; }
    if (!l.trim()) { campo = null; continue; }
    if (campo) actual[campo] += ' ' + l.trim().replace(/^>\s*/, '');
  }
  if (enJson && !actual) mal('Bloque ```json sin cerrar', jsonLinea);
  cerrar();
  return { cabecera, diapositivas, problemas };
}

// Spec completa de una diapositiva del guion (lo que recibe diapositiva_desde_spec).
export const specDe = (d) => {
  const { tipo: _t, id: _i, seccion: _s, ...resto } = d.campos || {};
  return { tipo: d.tipo, id: d.id, seccion: d.seccion, ...resto, ...(d.notas && !resto.notas ? { notas: d.notas } : {}) };
};

// «1.200 €» → 1200 · «3,5 %» → 3.5 · «−4» → -4 (para la pista de un número escrito como texto).
const numero = (v) => {
  let t = String(v).replace(/[\u2212\u2013]/g, '-').replace(/[^\d.,-]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  return Number.isFinite(+t) && t !== '' ? +t : 0;
};
const anchoTitulo = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().length;

// Devuelve { guion, nombre, diapositivas, errores, avisos, hallazgos }.
export function revisarGuion(texto, { archivo = null } = {}) {
  const g = leerGuion(texto);
  const out = [...g.problemas];
  const err = (msg, where = '') => out.push({ nivel: 'error', msg, where });
  const warn = (msg, where = '') => out.push({ nivel: 'aviso', msg, where });
  const c = g.cabecera;
  if (!c.titulo) err('Cabecera: falta «titulo»');
  const nombre = c.nombre || (archivo && path.basename(path.dirname(path.resolve(archivo)))) || '';
  if (!c.nombre) warn(`Cabecera: falta «nombre» (carpeta del deck)${nombre ? `; se usará «${nombre}»` : ''}`);
  if (nombre && !NOMBRE.test(nombre)) err(`Cabecera: nombre «${nombre}» no válido (minúsculas, números y guiones)`);
  if (c.estilo && !STYLES.includes(c.estilo)) err(`Cabecera: estilo «${c.estilo}» no existe. Válidos: ${STYLES.join(', ')}`);
  const estilos = listaCab(c.estilos);
  for (const e of listaCab(c.extras)) {
    if (EXTRAS_CDN.includes(e)) continue;
    if (!/^fx\/(?:experimental\/)?[a-z0-9-]+\.js$/.test(e)) err(`Cabecera: extra «${e}» no válido (katex, vc, d3-sankey, d3-cloud o fx/<efecto>.js)`);
    else if (!fs.existsSync(path.join(ROOT, e))) err(`Cabecera: extra «${e}» no existe en el motor`);
  }
  estilos.filter((e) => !STYLES.includes(e)).forEach((e) => err(`Cabecera: estilos incluye «${e}», que no es un estilo`));
  if (!c.publico) warn('Cabecera: falta «publico» (para quién es: decide el tono y el detalle)');
  if (!c.objetivo) warn('Cabecera: falta «objetivo» (qué debe pensar o hacer el público al acabar)');

  const D = g.diapositivas;
  if (!D.length) err('El guion no tiene diapositivas («## <id> · <tipo>»)');
  const vistos = new Map();
  D.forEach((d, k) => {
    const where = `${d.id ? '#' + d.id : 'diapositiva ' + (k + 1)} (línea ${d.linea})`;
    if (!d.id || !d.tipo) return; // ya avisado por el lector
    if (vistos.has(d.id)) err(`id «${d.id}» repetido (también en la línea ${vistos.get(d.id)})`, where); else vistos.set(d.id, d.linea);
    if (!d.seccion) err('Diapositiva antes de cualquier sección «# …»', where);
    if (!TIPOS.includes(d.tipo)) { err(`Tipo «${d.tipo}» no existe. Tipos: ${TIPOS.join(', ')}`, where); return; }
    if (!d.idea) warn('Falta «Idea:» (una frase con la única idea de la diapositiva)', where);
    if (d.animacion) {
      const FX = (revisarGuion._fx ||= efectos());
      for (const m of d.animacion.matchAll(/\b(data-fx|data-painter|data-title-fx|data-reveal)="([^"]+)"/g)) {
        for (const v of m[2].split(/\s+/).map((x) => x.split(':').pop())) if (!FX[m[1]].has(v)) err(`Animación: ${m[1]}="${v}" no existe en el motor`, where);
      }
    }
    if (!d.campos) { err(`Falta el bloque \`\`\`json con los campos de «${d.tipo}»: ${CAMPOS[d.tipo].join(', ')}`, where); return; }
    if (d.jsonRoto) return;
    for (const k of ['tipo', 'id', 'seccion']) if (k in d.campos) warn(`«${k}» dentro del JSON se ignora: sale del encabezado y de la sección`, where);
    const extra = Object.keys(d.campos).filter((k) => !CAMPOS[d.tipo].includes(k) && !['tipo', 'id', 'seccion'].includes(k));
    extra.forEach((k) => err(`Campo «${k}» no existe en «${d.tipo}». Campos válidos: ${CAMPOS[d.tipo].join(', ')}`, where));
    const r = Spec.safeParse(specDe(d));
    if (!r.success) for (const is of r.error.issues) {
      const ruta = is.path.join('.') || '(spec)';
      const valor = is.path.reduce((o, p) => (o == null ? o : o[p]), specDe(d));
      if (ruta === 'seccion' && !d.seccion) continue; // ya avisado: diapositiva sin sección
      const pista = is.code === 'invalid_type' && is.expected === 'number' && typeof valor === 'string' ? ` (los números van sin comillas y con punto decimal: ${ruta}: ${numero(valor)})` : '';
      err(`${ruta}: ${is.message}${pista}`, where);
    }
    const t = d.campos.titulo, max = XL.has(d.tipo) ? 24 : 28;
    if (t && anchoTitulo(t) > max) warn(`Título de ${anchoTitulo(t)} caracteres (máx. ~${max}): «${t}»`, where);
    if (DATOS.has(d.tipo) && !/ejemplo|sint[eé]tic|fuente/i.test(JSON.stringify(d.campos.nota ?? d.campos.grafico ?? '') + (d.campos.nota || ''))) {
      warn('Diapositiva con datos sin «nota» de origen: «Fuente: …» o «Datos de ejemplo»', where);
    }
    if (d.tipo === 'imagen' && d.campos.src && !/^(?:https?:|data:|\/\/)/.test(d.campos.src) && nombre) {
      const f = path.resolve(DECKS, nombre, d.campos.src);
      if (!fs.existsSync(f)) warn(`src «${d.campos.src}» no existe (${mostrar(f)})`, where);
    }
    if (d.tipo === 'libre') warn('Tipo «libre»: el HTML no se comprueba aquí; tras construir, pasa revisar al deck', where);
  });
  const validas = D.filter((d) => d.tipo && TIPOS.includes(d.tipo));
  if (validas.length && validas[0].tipo !== 'portada') warn('La primera diapositiva no es una portada', `#${validas[0].id}`);
  if (validas.length > 1 && validas.at(-1).tipo !== 'cierre') warn('La última diapositiva no es un cierre', `#${validas.at(-1).id}`);
  const min = parseFloat(c.duracion);
  if (min > 0 && D.length) {
    if (D.length > min * 1.5 + 2) warn(`${D.length} diapositivas para ${min} min: más de una cada 40 s; recorta o sube la duración`);
    else if (D.length < min / 3) warn(`${D.length} diapositivas para ${min} min: más de 3 min por diapositiva; divide las ideas`);
  }
  // Orden: cabecera y guion en general primero; después, por línea.
  const lin = (h) => +((h.where || '').match(/línea (\d+)/) || [, 0])[1];
  out.sort((a, b) => lin(a) - lin(b));
  const errores = out.filter((o) => o.nivel === 'error').length;
  return { guion: archivo ? mostrar(archivo) : null, nombre, cabecera: c, diapositivas: D.length, errores, avisos: out.length - errores, hallazgos: out, lista: D };
}

// Crea (o actualiza) el deck del guion. Las diapositivas existentes con el mismo id se sustituyen y
// todas quedan en el orden del guion; las del deck que no están en el guion se listan, no se borran.
export async function construirGuion(texto, { archivo = null, deck = null } = {}) {
  const r = revisarGuion(texto, { archivo });
  if (r.errores) return { ok: false, revision: r };
  const D = await import('./mcp/deck.mjs');
  const { revisar } = await import('./revisar.mjs');
  const nombre = deck || r.nombre;
  const c = r.cabecera;
  let creado = false;
  if (!fs.existsSync(path.join(DECKS, nombre, 'index.html'))) {
    const estilos = listaCab(c.estilos);
    D.crearDeck({ nombre, titulo: c.titulo, estilo: c.estilo || estilos[0] || 'suizo', estilos: estilos.length ? estilos : null, extras: listaCab(c.extras) });
    creado = true;
  }
  const pasos = [];
  let prev = null;
  const aplicadas = new Set();
  for (const d of r.lista) {
    let { html } = renderSpec(specDe(d));
    const a = aplicar(html, d);
    html = a.html;
    if (a.completa) aplicadas.add(d.id);
    const w = D.escribirDiapositiva(nombre, html, { despuesDe: prev, forzar: false });
    pasos.push({ id: d.id, guardado: w.guardado !== false, accion: w.accion, hallazgos: w.hallazgos.filter((h) => h.nivel === 'error') });
    if (w.guardado !== false) prev = d.id;
  }
  const final = revisar(nombre);
  const ids = new Set(r.lista.map((d) => d.id));
  const sobran = final.indice.map((x) => x.id).filter((id) => !ids.has(id));
  // «Animación:» que la spec no lleva (data-title-fx, demos…): quedan para escribir_diapositiva.
  const animaciones = r.lista.filter((d) => d.animacion && !/^ninguna\b/i.test(d.animacion) && !aplicadas.has(d.id)).map((d) => ({ id: d.id, animacion: d.animacion }));
  return { ok: pasos.every((p) => p.guardado), animaciones, deck: nombre, archivo: path.join(DECKS, nombre, 'index.html'), creado, pasos, sobran, revision: r, final };
}

// Aplica lo que de «Animación:» es un atributo de la <section>: data-title-fx (cualquier tipo) y
// data-painter (portada, separador y cierre, que ya pintan un fondo). completa: no queda nada a mano.
function aplicar(html, d) {
  const an = d.animacion || '';
  const attrs = [...an.matchAll(/\b(data-fx|data-painter|data-title-fx|data-reveal)="([^"]+)"/g)];
  if (!attrs.length) return { html, completa: /^ninguna\b/i.test(an) || !an };
  let hechos = 0;
  for (const [, k, v] of attrs) {
    const ok = k === 'data-title-fx' || (k === 'data-painter' && XL.has(d.tipo)) || (k === 'data-fx' && v === 'backdrop' && XL.has(d.tipo));
    if (!ok) continue;
    hechos++;
    if (k === 'data-fx') continue; // portada, separador y cierre ya lo llevan
    html = html.replace(/^<section\b[^>]*>/, (tag) => (new RegExp(`\\s${k}="`).test(tag) ? tag.replace(new RegExp(`\\s${k}="[^"]*"`), ` ${k}="${v}"`) : tag.replace(/>$/, ` ${k}="${v}">`)));
  }
  // Completa si todo lo que nombra la línea eran atributos aplicables y no describe nada más (piezas, demos).
  const resto = an.replace(/`?\b(?:data-fx|data-painter|data-title-fx|data-reveal)="[^"]+"`?/g, '').replace(/[\s,;.()y]+/g, '');
  return { html, completa: hechos === attrs.length && !resto };
}

const linea = (h) => `${h.nivel === 'error' ? 'ERROR' : 'aviso'}  ${h.where ? h.where + ' · ' : ''}${h.msg}`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [orden, arg] = positional();
  if (orden === 'campos') { const { fichaTipos } = await import('./mcp/ficha.mjs'); console.log(fichaTipos()); process.exit(0); }
  if (!['revisar', 'construir'].includes(orden) || !arg) { console.error('Uso: node tools/guion.mjs revisar|construir <guion.md> [--deck=<nombre>] [--json] · node tools/guion.mjs campos'); process.exit(2); }
  const archivo = path.resolve(arg);
  if (!fs.existsSync(archivo)) { console.error(`No existe ${archivo}`); process.exit(2); }
  const texto = fs.readFileSync(archivo, 'utf8');
  if (orden === 'revisar') {
    const r = revisarGuion(texto, { archivo });
    if (process.argv.includes('--json')) { const { lista, ...rest } = r; console.log(JSON.stringify(rest, null, 2)); }
    else {
      r.hallazgos.forEach((h) => console.log(linea(h)));
      console.log(`${r.guion}: ${r.diapositivas} diapositivas, ${r.errores} errores, ${r.avisos} avisos`);
    }
    process.exit(r.errores ? 1 : 0);
  }
  const deck = (process.argv.find((a) => a.startsWith('--deck=')) || '').slice(7) || null;
  const r = await construirGuion(texto, { archivo, deck });
  if (!r.revision.errores) r.revision.hallazgos.forEach((h) => console.log(linea(h)));
  if (!r.deck) { r.revision.hallazgos.forEach((h) => console.log(linea(h))); console.log('El guion tiene errores: no se ha construido nada. Corrígelo con «node tools/guion.mjs revisar».'); process.exit(1); }
  for (const p of r.pasos) console.log(`${p.guardado ? 'ok   ' : 'NO   '} #${p.id} ${p.accion || ''}${p.hallazgos.length ? ' · ' + p.hallazgos.map((h) => h.msg).join(' · ') : ''}`);
  if (r.animaciones.length) console.log(`Animaciones por aplicar a mano (leer_diapositiva + escribir_diapositiva):\n${r.animaciones.map((a) => `  #${a.id}: ${a.animacion}`).join('\n')}`);
  if (r.sobran.length) console.log(`En el deck pero no en el guion (no se han borrado): ${r.sobran.join(', ')}`);
  console.log(`${r.creado ? 'Creado' : 'Actualizado'} ${mostrar(r.archivo)} · ${r.final.diapositivas} diapositivas, ${r.final.errores} errores, ${r.final.avisos} avisos`);
  process.exit(r.ok && !r.final.errores ? 0 : 1);
}
