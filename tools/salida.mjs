// Carpetas comunes de las herramientas: la de los decks y la de salida (presentaciones empaquetadas y capturas).
//
// Decks: por defecto, decks/ en la raíz del motor. Para trabajar desde otro proyecto:
//   MOTOR_PROYECTO=<carpeta>  decks en <carpeta>/decks/ y salida en <carpeta>/output/
//   MOTOR_DECKS=<carpeta>     solo la carpeta de decks (manda sobre MOTOR_PROYECTO para los decks)
// Salida, por orden de prioridad:
//   --out=<carpeta>          opción en la línea de órdenes
//   MOTOR_OUT=<carpeta>      variable de entorno
//   <proyecto>/output        con MOTOR_PROYECTO
//   output/                  en la raíz del motor
// Una ruta relativa se resuelve desde el proyecto (MOTOR_PROYECTO) o, si no hay, desde la raíz del motor.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Skills del motor (formato Agent Skills, carpeta común entre clientes). .claude/skills es solo un enlace a ella.
export const SKILLS = path.join(ROOT, '.agents/skills');

const env = (k) => (process.env[k] || '').trim();
// Proyecto desde el que se trabaja (null: el propio motor).
export const PROYECTO = env('MOTOR_PROYECTO') ? path.resolve(env('MOTOR_PROYECTO')) : null;
const BASE = PROYECTO || ROOT;
// Carpeta de los decks activa.
export const DECKS = env('MOTOR_DECKS') ? path.resolve(BASE, env('MOTOR_DECKS')) : path.join(BASE, 'decks');
// ¿Los decks viven fuera de decks/ del motor?
export const EXTERNO = DECKS !== path.join(ROOT, 'decks');
// Árbol del proyecto cuyos archivos (imágenes, vídeos, deck.css) puede usar un deck externo.
export const ARBOL = EXTERNO ? (PROYECTO || path.dirname(DECKS)) : ROOT;

export function outDir(argv = process.argv) {
  const flag = argv.find((a) => a.startsWith('--out='));
  const dir = (flag && flag.slice(6)) || env('MOTOR_OUT') || 'output';
  return path.resolve(BASE, dir);
}

const dentro = (f, b) => f === b || f.startsWith(b + path.sep);
// Ruta para mostrar: relativa si está en el motor, absoluta si está fuera.
export const mostrar = (f) => (dentro(path.resolve(f), ROOT) ? path.relative(ROOT, f) || '.' : path.resolve(f));

// Qué sirve el servidor local: la raíz común del motor y de la carpeta de decks (para que las rutas
// relativas del deck al motor funcionen), pero solo los archivos de esos dos árboles.
export function raizServida() {
  if (!EXTERNO || dentro(ARBOL, ROOT)) return { root: ROOT, permitidas: [ROOT] };
  const a = ROOT.split(path.sep), b = ARBOL.split(path.sep);
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return { root: a.slice(0, n).join(path.sep) || path.sep, permitidas: [ROOT, ARBOL] };
}

// Argumentos posicionales, sin opciones --x ni --x=y.
export const positional = (argv = process.argv) => argv.slice(2).filter((a) => !a.startsWith('--'));
