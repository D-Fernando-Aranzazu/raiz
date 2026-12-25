import test from 'node:test';
import assert from 'node:assert/strict';
import { copiaLegible, duenoDe } from '../js/copia.js';
import { clave, crearHabito, leerCopia } from '../js/dominio.js';

const plan = { nombre: 'Leer', si: 'termino de almorzar', entonces: 'leo', minima: '2 páginas', completa: '10 páginas', porque: 'me calma', umbral: 2 };
const leer = { ...crearHabito({ ...plan, dias: [0, 1, 3] }, { id: 'x1', hoy: '2026-03-02', ranura: 0 }), editado: 7 };
const reg = (fecha, estado, mas = {}) => ({ clave: clave('x1', fecha), habito: 'x1', fecha, estado, nota: '', hecho: '', editado: 5, ...mas });
const datos = {
  habitos: [leer],
  registros: [reg('2026-03-05', 'no', { nota: 'turno largo' }), reg('2026-03-04', 'completo', { hecho: '12 páginas' }), reg('2026-03-03', 'minimo')],
  lineas: [{ fecha: '2026-03-04', texto: 'Llovió.\nY "leí".', editado: 3 }],
  revisiones: [{ semana: '2026-03-02', funciono: 'el bus', noFunciono: '', ajuste: 'leer antes', editado: 9 }],
  borradores: { '2026-03-09': { semana: '2026-03-09', funciono: 'a medias', noFunciono: '', ajuste: '' } },
  corte: 3,
};
const texto = copiaLegible(datos, 'aparato-1', new Date(2026, 2, 5, 18, 4));
const copia = JSON.parse(texto);

test('la copia de la carpeta se entiende sin conocer la app', () => {
  assert.equal(copia.actualizada, 'jueves 5 de marzo de 2026, 18:04');
  assert.match(copia.leeme.join(' '), /3 a\. m\./);
  assert.match(copia.leeme.join(' '), /no vuelve a la app/);
  const [h] = copia.habitos;
  assert.equal(h.plan, 'Si termino de almorzar, entonces leo.');
  assert.equal(h.cuando, 'lunes, miércoles y domingo');
  assert.equal(h.enPausa, false);
  assert.deepEqual(copia.registros.map((r) => [r.dia, r.nombre, r.respuesta, r.nota]), [
    ['martes 3 de marzo de 2026', 'Leer', 'Mínimo: 2 páginas', ''],
    ['miércoles 4 de marzo de 2026', 'Leer', 'Completo: 12 páginas', ''],
    ['jueves 5 de marzo de 2026', 'Leer', 'No hoy', 'turno largo'],
  ]);
  assert.equal(copia.lineas[0].dia, 'miércoles 4 de marzo de 2026');
  assert.equal(copia.revisiones[0].dias, '2 al 8 de marzo de 2026');
  assert.equal(copia.revisionesAMedias[0].funciono, 'a medias');
});

test('cada día marcado y cada línea ocupan un renglón', () => {
  const renglones = texto.split('\n');
  assert.equal(renglones.filter((r) => r.includes('"respuesta"')).length, 3);
  assert.ok(renglones.some((r) => r.includes('Llovió.') && r.includes('leí')));
});

test('la misma copia se puede importar sin perder nada', () => {
  const v = leerCopia(texto);
  const porClave = (a, b) => a.clave.localeCompare(b.clave);
  assert.deepEqual(v.habitos, datos.habitos);
  assert.deepEqual(v.registros.sort(porClave), [...datos.registros].sort(porClave));
  assert.deepEqual(v.lineas, datos.lineas);
  assert.deepEqual(v.revisiones, datos.revisiones);
  assert.equal(v.omitidos, 0);
});

test('los días de un hábito se dicen en palabras, y vacía también es válida', () => {
  const con = (dias) => JSON.parse(copiaLegible({ ...datos, habitos: [crearHabito({ ...plan, dias }, { id: 'x1', hoy: '2026-03-02', ranura: 0 })] }, 'a')).habitos[0].cuando;
  assert.equal(con(null), 'cuando pueda');
  assert.equal(con([0, 1, 2, 3, 4, 5, 6]), 'todos los días');
  assert.equal(con([6]), 'sábado');
  assert.equal(leerCopia(copiaLegible({ habitos: [], registros: [], lineas: [], revisiones: [], corte: 0 }, 'a')).habitos.length, 0);
});

test('sabe de qué aparato es una copia', () => {
  assert.equal(duenoDe(texto), 'aparato-1');
  assert.equal(duenoDe('{"app":"raiz"}'), 'desconocido', 'una copia exportada a mano no dice de quién es');
  assert.equal(duenoDe(texto.slice(0, 200)), null, 'cortada');
  assert.equal(duenoDe(''), null);
});
