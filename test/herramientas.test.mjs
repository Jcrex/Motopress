// revisar con errores sembrados, control de acceso del servidor estático y contrato del servidor MCP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

delete process.env.MOTOR_PROYECTO;
delete process.env.MOTOR_DECKS;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIJO = path.join(ROOT, 'test/fijos/herramientas.json');
const { revisar } = await import('../tools/revisar.mjs');
const { servir } = await import('../tools/servidor.mjs');

test('revisar encuentra los errores sembrados', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'output', '.prueba-'));
  try {
    const plantilla = fs.readFileSync(path.join(ROOT, '.claude/skills/crear-presentacion/plantilla.html'), 'utf8')
      .replace(/(?<=(?:src|href)=")\.\.\/\.\.\//g, path.relative(dir, ROOT) + '/');
    const html = plantilla.replace(/<div class="stage">[\s\S]*<\/div>\n<\/main>/, `<div class="stage">
<section class="slide" id="a" data-section="x" data-title="x" data-fx="no-existe"><p style="color:#ff0000">x</p></section>
<section class="slide" id="a" data-section="x" data-title="x"><p>y</p></section>
<section class="slide" id="b" data-title="x"><p>z</p></section>
</div>
</main>`);
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    fs.writeFileSync(path.join(dir, 'deck.css'), '');
    const msgs = revisar(dir + '/index.html').hallazgos.filter((h) => h.nivel === 'error').map((h) => h.msg).join('\n');
    assert.match(msgs, /data-fx="no-existe"/);
    assert.match(msgs, /id="a" aparece 2 veces/);
    assert.match(msgs, /Color literal/);
    assert.match(msgs, /Falta data-section/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('revisar no da errores en los decks del motor', () => {
  for (const d of ['motor-pruebas', 'atlas/original', 'atlas/completo']) assert.equal(revisar(d).errores, 0, d);
});

test('el servidor estático no sirve nada fuera de los árboles permitidos', async () => {
  const s = await servir();
  try {
    const st = async (u) => (await fetch(s.url + u)).status;
    assert.equal(await st('engine/engine.js'), 200);
    assert.equal(await st('.mcp.json'), 404);
    assert.equal(await st('planning/atlas/atlas.db'), 404);
    assert.notEqual(await st('%2e%2e/%2e%2e/etc/passwd'), 200);
    // fetch no deja cambiar Host: se usa http.request.
    const status = await new Promise((ok, ko) => http.get({ host: '127.0.0.1', port: s.port, path: '/engine/engine.js', headers: { Host: 'evil.example' } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', ko));
    assert.equal(status, 403);
  } finally { await s.close(); }
  const otro = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-arbol-'));
  fs.writeFileSync(path.join(otro, 'a.txt'), 'a');
  fs.writeFileSync(path.join(otro, '.env'), 'x');
  const s2 = await servir({ root: '/', permitidas: [ROOT, otro] });
  try {
    const st = async (u) => (await fetch(s2.url + u.replace(/^\//, ''))).status;
    assert.equal(await st(path.join(ROOT, 'engine/engine.js')), 200);
    assert.equal(await st(path.join(otro, 'a.txt')), 200);
    assert.equal(await st(path.join(otro, '.env')), 404);
    assert.equal(await st('/etc/hostname'), 403);
  } finally { await s2.close(); fs.rmSync(otro, { recursive: true, force: true }); }
});

// Cliente MCP mínimo por stdio.
async function mcp(llamadas, env = {}) {
  const p = spawn(process.execPath, ['tools/mcp/servidor.mjs'], { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } });
  let buf = '', id = 0;
  const pend = new Map();
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) { const m = JSON.parse(l); pend.get(m.id)?.(m); } } });
  const rpc = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n'); });
  try {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const out = [init.result];
    for (const [m, a] of llamadas) out.push((await rpc(m, a)).result);
    return out;
  } finally { p.kill(); }
}

// Las evaluaciones del proyecto vecino dependen de los nombres, el orden y los esquemas de las herramientas.
// Si un cambio es deliberado, regenera el fijo con: MOTOR_FIJAR=1 npm test
test('MCP: herramientas, recursos y skills', async () => {
  const [init, tools, recursos, skills, prompts] = await mcp([['tools/list'], ['resources/list'], ['skills/list'], ['prompts/list']]);
  assert.match(init.instructions, /Motor en uso:/);
  if (process.env.MOTOR_FIJAR) { fs.mkdirSync(path.dirname(FIJO), { recursive: true }); fs.writeFileSync(FIJO, JSON.stringify(tools, null, 1) + '\n'); }
  assert.deepEqual(tools, JSON.parse(fs.readFileSync(FIJO, 'utf8')), 'tools/list ha cambiado (MOTOR_FIJAR=1 npm test si es a propósito)');
  const uris = recursos.resources.map((r) => r.uri);
  for (const u of ['motor://guia', 'motor://catalogo', 'motor://estilos', 'motor://react-bits/recetas', 'motor://deck/motor-pruebas', 'skill://crear-presentacion/SKILL.md']) assert.ok(uris.includes(u), u);
  assert.deepEqual(skills.skills.map((s) => s.frontmatter.name).sort(), ['crear-presentacion', 'portar-react-bits']);
  assert.deepEqual(prompts.prompts.map((x) => x.name), ['nueva-presentacion', 'mejorar-deck', 'portar-componente']);
});

test('MCP: catalogo de tipos, un spec rechazado y el índice como recurso', async () => {
  const [, cat, mal, idx] = await mcp([
    ['tools/call', { name: 'catalogo', arguments: { parte: 'tipos' } }],
    ['tools/call', { name: 'diapositiva_desde_spec', arguments: { deck: 'motor-pruebas', spec: { tipo: 'cifra', id: 'x', titulo: 'x' } } }],
    ['resources/read', { uri: 'motor://deck/motor-pruebas' }],
  ]);
  assert.equal(JSON.parse(idx.contents[0].text).diapositivas[0].id, 'portada');
  assert.match(cat.content[0].text, /diapositiva_desde_spec/);
  assert.equal(mal.isError, true);
});
