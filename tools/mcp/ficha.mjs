// Ficha de tipos: los campos exactos de cada tipo de diapositiva_desde_spec en notación compacta.
// El esquema de `spec` es un oneOf de unos 19 500 caracteres y algunos servidores de modelos locales
// (Ollama 0.40) lo recortan al montar el prompt; esta ficha dice lo mismo en ~1 000 tokens.
// Se genera del esquema zod en cada arranque, así que no hay copia que mantener a mano.
import { z } from 'zod';
import { Spec } from './tipos.mjs';

const COMUNES = ['tipo', 'id', 'seccion', 'titulo', 'kicker', 'notas'];

function tipo(s) {
  if ('const' in s) return JSON.stringify(s.const);
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(' | ');
  const alt = s.anyOf || s.oneOf;
  if (alt) return [...new Set(alt.filter((x) => x.type !== 'null').map(tipo))].join(' | ');
  if (s.type === 'array') {
    const tupla = s.prefixItems || (Array.isArray(s.items) ? s.items : null);
    if (tupla) return `[${tupla.map(tipo).join(', ')}]`;
    const lim = [['mín.', 'minItems'], ['máx.', 'maxItems']].filter(([, c]) => c in s).map(([k, c]) => `${k} ${s[c]}`).join(' ');
    return `lista de ${tipo(s.items || {})}${lim ? ` (${lim})` : ''}`;
  }
  if (s.type === 'object') {
    const req = new Set(s.required || []);
    return `{${Object.entries(s.properties || {}).map(([k, v]) => `${k}${req.has(k) ? '' : '?'}: ${tipo(v)}`).join(', ')}}`;
  }
  if (s.type === 'number') return 'número';
  if (s.type === 'integer') return 'entero';
  if (s.type === 'boolean') return 'booleano';
  if (s.type === 'string') return 'texto' + ('maxLength' in s ? ` (máx. ${s.maxLength})` : '');
  return 'cualquiera';
}

export function fichaTipos() {
  const esquema = z.toJSONSchema(Spec, { io: 'input', unrepresentable: 'any' });
  const variantes = esquema.oneOf || esquema.anyOf || [];
  const l = [
    '## Campos de `diapositiva_desde_spec`',
    '',
    'Usa **exactamente** estos nombres de campo dentro de `spec`; no inventes otros. Los números van sin comillas (`"valor": 847`, no `"847"`). Un campo con `?` es opcional.',
    '',
    'Comunes a todos los tipos: `tipo`, `id` (minúsculas y guiones), `seccion`, `titulo` (máx. 40 caracteres), `kicker?`, `notas?`.',
    '',
  ];
  for (const v of variantes) {
    const req = new Set(v.required || []);
    const campos = Object.entries(v.properties).filter(([k]) => !COMUNES.includes(k)).map(([k, s]) => `\`${k}${req.has(k) ? '' : '?'}\`: ${tipo(s)}`);
    l.push(`- **${v.properties.tipo.const}** · ${campos.length ? campos.join('; ') : 'solo los comunes'}`);
  }
  l.push('', 'Ejemplo: `{"deck": "ventas", "spec": {"tipo": "cifra", "id": "pedidos", "seccion": "Datos", "titulo": "Pedidos del trimestre", "valor": 12480, "delta": {"texto": "+18 %", "sentido": "sube"}}}`', '');
  return l.join('\n');
}
