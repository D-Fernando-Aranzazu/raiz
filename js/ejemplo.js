// Un año inventado, para mostrar cómo se vería el árbol. Vive solo en memoria:
// nunca se guarda ni se mezcla con los datos reales.
import { clave, crearHabito } from './dominio.js';
import { diaSemana, lunesDe, sumar } from './fechas.js';

const TODOS = [0, 1, 2, 3, 4, 5, 6];
const HABITOS = [
  // [nombre, días, umbral, día de inicio, probabilidad de cumplir]
  ['Leer', TODOS, 2, 0, 0.78],
  ['Entrenar', [1, 3, 5, 6], 2, 0, 0.7],
  ['Estudiar', [1, 2, 3, 4, 5], 2, 20, 0.66],
  ['Inglés', TODOS, 2, 45, 0.6],
  ['Ser buen tío', null, 7, 10, 0.2],
  ['Menos YouTube', TODOS, 2, 90, 0.5],
];

export function arbolDeEjemplo(hoy, dias = 365) {
  let s = 7;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const inicio = sumar(hoy, -dias);
  const habitos = [];
  const registros = [];
  HABITOS.forEach(([nombre, d, umbral, desde, gana], i) => {
    const id = `ejemplo-${i}`;
    const creado = sumar(inicio, Math.round((desde * dias) / 365));
    habitos.push(crearHabito(
      { nombre, si: 'llega el momento', entonces: 'hago la mínima', minima: 'un poco', completa: 'todo', umbral, dias: d },
      { id, hoy: creado, ranura: i },
    ));
    const fin = nombre === 'Inglés' ? sumar(hoy, -9) : hoy; // Una rama algo seca.
    for (let f = creado; f <= fin; f = sumar(f, 1)) {
      const u = azar();
      if (d && !d.includes(diaSemana(f))) continue;
      const estado = u < gana * 0.6 ? 'completo' : u < gana ? 'minimo' : u < gana + 0.1 ? 'no' : null;
      if (estado) registros.push({ clave: clave(id, f), habito: id, fecha: f, estado, nota: estado === 'no' ? 'turno largo' : '', editado: 0 });
    }
  });
  const revisiones = [];
  for (let l = sumar(lunesDe(inicio), 21); l < lunesDe(hoy); l = sumar(l, 7)) {
    if (azar() < 0.6) revisiones.push({ semana: l, funciono: '', noFunciono: '', ajuste: '', editado: 0 });
  }
  const lineas = Array.from({ length: 12 }, (_, i) => ({ fecha: sumar(hoy, -3 - i * 5), texto: 'una línea', editado: 0 }));
  return { habitos, registros, revisiones, lineas };
}
