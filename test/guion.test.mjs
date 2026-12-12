// Guiones: la plantilla de la skill es válida, los errores típicos se detectan y el deck se construye.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-guion-'));
process.env.MOTOR_PROYECTO = P;
delete process.env.MOTOR_DECKS;
const { revisarGuion, construirGuion, leerGuion } = await import('../tools/guion.mjs');
const PLANTILLA = fs.readFileSync(path.join(ROOT, '.agents/skills/escribir-guion-presentacion/assets/plantilla-guion.md'), 'utf8');
after(() => fs.rmSync(P, { recursive: true, force: true }));

test('la plantilla de la skill es un guion sin errores ni avisos', () => {
  const r = revisarGuion(PLANTILLA);
  assert.equal(r.errores, 0, JSON.stringify(r.hallazgos));
  assert.equal(r.avisos, 0, JSON.stringify(r.hallazgos));
  assert.equal(r.nombre, 'robots-almacen');
});

test('lee secciones, ideas, hechos, animación y notas', () => {
  const g = leerGuion('---\ntitulo: T\nnombre: t\n---\n# S\n## a · cita\nIdea: una.\nHechos: dato\nque sigue.\nAnimación: `data-title-fx="rise"`\nNotas: hola\n```json\n{ "titulo": "T", "texto": "x" }\n```\n');
  const [d] = g.diapositivas;
  assert.equal(d.seccion, 'S');
  assert.equal(d.hechos, 'dato que sigue.');
  assert.equal(d.animacion, '`data-title-fx="rise"`');
  assert.deepEqual(d.campos, { titulo: 'T', texto: 'x' });
});

test('detecta los errores típicos de un modelo', () => {
  const malo = PLANTILLA
    .replace('"valor": 38,', '"valor": "1.200 €", "color": "rojo",')
    .replace('## plan · proceso', '## Plan de fases')
    .replace('"estado": "hecho"', '"estado": "ok"')
    .replace('estilo: suizo', 'estilo: oscuro')
    .replace('Idea: presentar el piloto y a quién afecta.', 'Idea: presentar.\nAnimación: `data-title-fx="explota"`');
  const msgs = revisarGuion(malo).hallazgos.filter((h) => h.nivel === 'error').map((h) => h.msg).join('\n');
  assert.match(msgs, /valor: .*valor: 1200\)/);
  assert.match(msgs, /Campo «color» no existe en «cifra»/);
  assert.match(msgs, /Encabezado «## Plan de fases»/);
  assert.match(msgs, /items\.0\.estado/);
  assert.match(msgs, /estilo «oscuro» no existe/);
  assert.match(msgs, /data-title-fx="explota" no existe/);
});

test('construye el deck, aplica animaciones de atributo y es idempotente', async () => {
  const g = PLANTILLA.replace('Idea: presentar el piloto y a quién afecta.', 'Idea: presentar el piloto.\nAnimación: `data-painter="grano"` `data-title-fx="pliega"`')
    .replace('Idea: los riesgos están identificados y tienen dueño.', 'Idea: riesgos con dueño.\nAnimación: borde `chispa`');
  const r = await construirGuion(g);
  assert.ok(r.ok && r.creado);
  assert.equal(r.final.errores, 0);
  assert.deepEqual(r.final.indice.map((x) => x.id), ['portada', 'picking-lento', 'coste-hoy', 'plan', 'resultado-esperado', 'riesgos', 'decision']);
  assert.deepEqual(r.animaciones.map((a) => a.id), ['riesgos']);
  const html = fs.readFileSync(r.archivo, 'utf8');
  assert.match(html, /id="portada"[^>]*data-painter="grano"[^>]*data-title-fx="pliega"/);
  const r2 = await construirGuion(g);
  assert.ok(!r2.creado);
  assert.equal(r2.final.diapositivas, 7);
});

test('un guion con errores no construye nada', async () => {
  const r = await construirGuion(PLANTILLA.replace('nombre: robots-almacen', 'nombre: otro').replace('"valor": 38', '"valor": "38"'));
  assert.equal(r.ok, false);
  assert.ok(!fs.existsSync(path.join(P, 'decks/otro')));
});
