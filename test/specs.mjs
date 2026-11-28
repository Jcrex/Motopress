// Una especificación mínima válida de cada tipo de diapositiva_desde_spec (la usan las pruebas).
export const SPECS = {
  portada: { titulo: 'Portada de prueba', lead: 'Subtítulo' },
  separador: { titulo: 'Separador' },
  cierre: { titulo: 'Gracias' },
  cifra: { titulo: 'Una cifra', valor: 847, sufijo: ' ms', etiqueta: 'latencia', delta: { texto: '12 %', sentido: 'baja' }, texto: 'Explicación', nota: 'Datos de ejemplo' },
  cifras: { titulo: 'Varias cifras', items: [{ valor: 12, etiqueta: 'uno' }, { valor: 3.5, decimales: 1, etiqueta: 'dos' }], pasos: true },
  tarjetas: { titulo: 'Tarjetas', items: [{ titulo: 'A', texto: 'texto a' }, { titulo: 'B', texto: 'texto b', etiqueta: 'nuevo' }] },
  problema: { titulo: 'Problema', problema: { titulo: 'Lento', texto: 'tarda' }, solucion: { titulo: 'Caché', texto: 'rápido' }, claves: ['uno', 'dos'], pasos: true },
  proceso: { titulo: 'Proceso', pasos_proceso: [{ titulo: 'Uno' }, { titulo: 'Dos', detalle: 'detalle' }, { titulo: 'Tres' }], pasos: true },
  comparacion: { titulo: 'Comparación', columnas: [{ titulo: 'A', puntos: ['x', 'y'] }, { titulo: 'B', puntos: ['z'] }], destacar: 1 },
  grafico: { titulo: 'Gráfico', grafico: { tipo: 'barras', datos: [['a', 1], ['b', 2]] }, nota: 'Datos de ejemplo' },
  tabla: { titulo: 'Tabla', columnas: ['Nombre', 'Valor'], filas: [['a', 1.5], ['b', 2]] },
  imagen: { titulo: 'Imagen', src: 'https://example.com/a.png', alt: 'una imagen' },
  terminal: { titulo: 'Terminal', lineas: [{ cmd: true, texto: 'ls' }, { texto: 'a b c' }] },
  cita: { titulo: 'Cita', texto: 'Una frase', autor: 'Alguien' },
  checklist: { titulo: 'Checklist', items: [{ texto: 'uno', estado: 'hecho' }, { texto: 'dos', estado: 'en curso' }, { texto: 'tres', estado: 'pendiente' }] },
  libre: { titulo: 'Libre', cuerpo: '<p>Texto libre</p>', cuerpoClase: 'stack' },
};

export const spec = (tipo, id = tipo) => ({ tipo, id, seccion: 'Pruebas', ...SPECS[tipo] });
