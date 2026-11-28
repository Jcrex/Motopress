// Tipos de diapositiva, edición por diapositivas y decks fuera del motor (MOTOR_PROYECTO).
// Todo ocurre en un proyecto temporal: no toca decks/ del motor.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spec } from './specs.mjs';

const P = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-prueba-'));
process.env.MOTOR_PROYECTO = P;
delete process.env.MOTOR_DECKS;
delete process.env.MOTOR_OUT;
const { ROOT, DECKS, EXTERNO, outDir } = await import('../tools/salida.mjs');
const D = await import('../tools/mcp/deck.mjs');
const { renderSpec, TIPOS } = await import('../tools/mcp/tipos.mjs');
const { revisar } = await import('../tools/revisar.mjs');

before(() => D.crearDeck({ nombre: 'prueba', titulo: 'Prueba' }));
after(() => fs.rmSync(P, { recursive: true, force: true }));

test('MOTOR_PROYECTO: decks y salida en el proyecto', () => {
  assert.equal(DECKS, path.join(P, 'decks'));
  assert.equal(outDir([]), path.join(P, 'output'));
  assert.ok(EXTERNO);
  assert.deepEqual(D.listarDecks(), ['prueba']);
});

test('crear_deck reescribe las rutas al motor y devuelve la ruta absoluta', () => {
  const r = D.crearDeck({ nombre: 'otro', titulo: 'Otro', extras: ['katex'] });
  assert.equal(r.archivo, path.join(P, 'decks/otro/index.html'));
  const html = fs.readFileSync(r.archivo, 'utf8');
  const tokens = html.match(/href="([^"]*themes\/tokens\.css)"/)[1];
  assert.equal(path.resolve(path.dirname(r.archivo), tokens), path.join(ROOT, 'themes/tokens.css'));
  for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) {
    if (/^https?:|^deck\.css$/.test(m[1])) continue;
    assert.ok(fs.existsSync(path.resolve(path.dirname(r.archivo), m[1])), `${m[1]} no existe`);
  }
  assert.throws(() => D.crearDeck({ nombre: 'otro', titulo: 'Otro' }), /Ya existe/);
});

test('cada tipo de spec se guarda sin errores de revisar', () => {
  for (const tipo of TIPOS) {
    const { html } = renderSpec(spec(tipo));
    const r = D.escribirDiapositiva('prueba', html);
    assert.equal(r.guardado, true, `${tipo}: ${JSON.stringify(r.hallazgos)}`);
    assert.deepEqual(r.hallazgos.filter((h) => h.nivel === 'error'), [], tipo);
  }
  const rv = revisar('prueba');
  assert.equal(rv.errores, 0, JSON.stringify(rv.hallazgos));
  assert.equal(rv.diapositivas, TIPOS.length);
  // El cierre queda el último aunque se haya escrito antes que otros tipos.
  assert.equal(rv.indice.at(-1).id, 'cierre');
});

test('mover, sustituir y borrar mantienen el orden', () => {
  const ids = () => revisar('prueba').indice.map((x) => x.id);
  D.moverDiapositiva('prueba', 'tabla', 'portada');
  assert.equal(ids()[1], 'tabla');
  const r = D.escribirDiapositiva('prueba', renderSpec({ ...spec('cita'), texto: 'Otra frase' }).html);
  assert.equal(r.accion, 'sustituida');
  assert.match(D.leerDiapositiva('prueba', 'cita'), /Otra frase/);
  const antes = ids().length;
  D.borrarDiapositiva('prueba', 'tabla');
  assert.equal(ids().length, antes - 1);
  assert.ok(!ids().includes('tabla'));
});

test('una escritura que añade errores no se guarda', () => {
  const antes = fs.readFileSync(D.rutaDeck('prueba'), 'utf8');
  const r = D.escribirDiapositiva('prueba', '<section class="slide" id="mala" data-section="x" data-title="x" data-fx="no-existe"><p>x</p></section>');
  assert.equal(r.guardado, false);
  assert.ok(r.hallazgos.some((h) => /no-existe/.test(h.msg)));
  assert.equal(fs.readFileSync(D.rutaDeck('prueba'), 'utf8'), antes);
});

test('borrar la única diapositiva deja el deck vacío sin error', () => {
  D.crearDeck({ nombre: 'vacio', titulo: 'Vacío' });
  D.escribirDiapositiva('vacio', renderSpec(spec('cita')).html);
  const r = D.borrarDiapositiva('vacio', 'cita');
  assert.equal(r.guardado, true);
  assert.deepEqual(r.hallazgos, []);
  assert.match(r.motivo, /vacío/);
});

test('revisar avisa de imágenes locales que no existen', () => {
  fs.mkdirSync(path.join(P, 'docs/img'), { recursive: true });
  fs.writeFileSync(path.join(P, 'docs/img/a.png'), '');
  D.escribirDiapositiva('prueba', renderSpec({ ...spec('imagen', 'img-ok'), src: '../../docs/img/a.png' }).html);
  D.escribirDiapositiva('prueba', renderSpec({ ...spec('imagen', 'img-mal'), src: '../../docs/img/nada.png' }).html);
  const avisos = revisar('prueba').hallazgos.filter((h) => /no existe \(/.test(h.msg));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0].where, /^#img-mal /);
});

test('el motor no está dentro del proyecto temporal', () => {
  assert.ok(!ROOT.startsWith(P));
});

test('revisar avisa de piezas por pasos mal montadas', () => {
  const libre = (id, cuerpo) => renderSpec({ tipo: 'libre', id, seccion: 'Pasos', titulo: id, cuerpo }).html;
  D.escribirDiapositiva('prueba', libre('ret', '<div class="reticula"><div data-target="0">a</div><div data-target="1">b</div><div data-target="2">c</div></div><span data-step hidden></span>'));
  D.escribirDiapositiva('prueba', libre('maz', '<div class="mazo"><article class="panel"><div>a</div></article><article class="panel" data-step>b</article><article class="panel">c</article></div>'));
  D.escribirDiapositiva('prueba', libre('pal', '<div class="paleta" data-words="A|B|C" data-pasos></div>'));
  D.escribirDiapositiva('prueba', libre('ok', '<div class="mazo"><article class="panel">a</article><article class="panel" data-step>b</article></div><div class="paleta" data-words="A|B" data-pasos></div>'));
  const h = revisar('prueba').hallazgos;
  const de = (id) => h.filter((x) => x.where.startsWith(`#${id} `)).map((x) => x.msg).join('\n');
  assert.match(de('ret'), /retícula no llega/);
  assert.match(de('maz'), /1 tarjeta\(s\) sin data-step/);
  assert.match(de('pal'), /3 palabras y 0 data-step/);
  assert.doesNotMatch(de('ok'), /mazo|paleta/);
});
