import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dominio.js';
import { sumar } from '../js/fechas.js';
import { leerCantidad, observaciones, pareja, regresos, totalDe } from '../js/miradas.js';
import { AVES } from '../js/aves.js';
import { VISITANTES, llegadas, visitasDe } from '../js/visitantes.js';

const TODOS = [0, 1, 2, 3, 4, 5, 6];
const habito = (id = 'a', extra = {}) => D.crearHabito({ nombre: id, si: 's', entonces: 'e', minima: '2 páginas', completa: '10 páginas', porque: '', umbral: 2, dias: TODOS, ...extra }, { id, hoy: '2026-01-01', ranura: 0 });
const reg = (fecha, estado = 'completo', h = 'a', nota = '', hecho = '') => ({ clave: D.clave(h, fecha), habito: h, fecha, estado, nota, hecho, editado: 1 });
const dia = (n) => sumar('2026-01-01', n);
const serie = (n, f = (i) => reg(dia(i))) => Array.from({ length: n }, (_, i) => f(i)).flat().filter(Boolean);
const llega = (registros, extra = {}) => llegadas({ habitos: [habito()], registros, revisiones: [], lineas: [], ...extra });

test('lee cantidades en español', () => {
  const lee = (t) => { const q = leerCantidad(t); return q && [q.n, q.raiz]; };
  assert.deepEqual(lee('10 páginas'), [10, 'pagina']);
  assert.deepEqual(lee('1 flexión'), lee('1 flexiones'));
  assert.deepEqual(lee('una hora de estudio'), [60, 'minuto']);
  assert.deepEqual(lee('2h'), [120, 'minuto']);
  assert.deepEqual(lee('10.000 pasos'), [10000, 'paso']);
  assert.deepEqual(lee('1,5 km'), [1.5, 'km']);
  assert.deepEqual(lee('2 o 3 páginas'), [2, 'pagina']);
  assert.deepEqual(lee('una sola página'), [1, 'pagina']);
  for (const vago of ['cerrarlo una vez', 'un poco', 'un buen rato', 'dos', 'undécimo intento', '']) assert.equal(lee(vago), null, vago);
});

test('suma lo hecho con las palabras que tenía el plan ese día', () => {
  const h = habito();
  assert.equal(totalDe(h, [reg(dia(1)), reg(dia(2), 'minimo'), reg(dia(3), 'no')]), '12 páginas');
  assert.equal(totalDe(h, [reg(dia(1), 'completo', 'a', '', '3 páginas')]), '3 páginas', 'cambiar el plan no reescribe el pasado');
  const e = habito('a', { minima: '1 flexión', completa: '30 minutos de rutina' });
  assert.equal(totalDe(e, [reg(dia(1), 'minimo'), reg(dia(2), 'minimo'), ...serie(10, (i) => reg(dia(i + 5)))]), '5 horas y 2 flexiones');
  const cinco = (minima, completa) => totalDe(habito('a', { minima, completa }), serie(10, (i) => reg(dia(i), i % 2 ? 'minimo' : 'completo')));
  assert.equal(cinco('1.000 pasos', '10.000 pasos'), '55.000 pasos');
  assert.equal(cinco('1 km', '5 km'), '30 km');
  assert.equal(cinco('1 clase', '2 clases'), '15 clases');
  assert.equal(cinco('un párrafo', '25 minutos sin celular'), '2 horas y 5 párrafos');
  assert.equal(totalDe(habito('a', { minima: 'algo', completa: 'todo' }), [reg(dia(1))]), null);
});

test('cada visitante tiene dibujo, pista y motivo', () => {
  assert.equal(VISITANTES.length, 12);
  for (const v of VISITANTES) {
    assert.equal(typeof AVES[v.id], 'function', v.id);
    assert.ok(v.pista && v.motivo && v.dato && v.nombre && v.cientifico);
    assert.doesNotMatch(AVES[v.id](), /undefined|NaN/);
  }
});

test('las llegadas dependen de lo que hiciste', () => {
  assert.equal(llega([]).size, 0);
  assert.deepEqual([...llega([reg(dia(0), 'no'), reg(dia(1), 'minimo')])], [['copeton', dia(1)]]);
  assert.equal(llega(serie(7)).get('mirla'), dia(6));
  assert.equal(llega(serie(100)).get('carpintero'), dia(99));
  assert.equal(llega(serie(100)).get('tucaneta'), dia(49));
  assert.equal(llega(serie(10, (i) => reg(dia(i), 'minimo'))).get('colibri'), dia(9));
  assert.equal(llega(serie(5, (i) => reg(dia(i), 'no', 'a', 'turno'))).get('morfo'), dia(4));
  assert.equal(llega([reg(dia(0)), reg(dia(0), 'minimo', 'b')], { habitos: [habito(), habito('b')] }).get('azulejo'), dia(0));
  assert.equal(llega([], { lineas: serie(5, (i) => ({ fecha: dia(i), texto: 'x' })) }).get('currucutu'), dia(4));
});

test('el barranquero premia volver, no la perfección', () => {
  assert.equal(llega(serie(30)).has('barranquero'), false);
  assert.equal(llega([reg(dia(0)), reg(dia(4))]).has('barranquero'), false, 'tres días no bastan');
  assert.equal(llega([reg(dia(0)), reg(dia(5), 'minimo')]).get('barranquero'), dia(5));
});

test('el gallito llega cuando todas las ramas reciben hoja en la semana', () => {
  const habitos = ['a', 'b', 'c'].map((x) => habito(x));
  const r = [reg('2026-01-05'), reg('2026-01-06', 'minimo', 'b')];
  assert.equal(llega(r, { habitos }).has('gallito'), false);
  assert.equal(llega([...r, reg('2026-01-09', 'completo', 'c')], { habitos }).get('gallito'), '2026-01-09');
});

test('las visitas cambian con el día y siempre incluyen a quien acaba de llegar', () => {
  const mapa = new Map(VISITANTES.slice(0, 9).map((v) => [v.id, dia(0)]));
  mapa.set('condor', dia(40));
  const grupos = new Set(serie(12, (i) => [visitasDe(mapa, dia(i + 20)).join()]));
  assert.ok(grupos.size > 6);
  assert.ok(visitasDe(mapa, dia(40)).includes('condor'));
  assert.ok(!visitasDe(mapa, dia(39)).includes('condor'));
  assert.deepEqual(visitasDe(mapa, dia(30)), visitasDe(mapa, dia(30)));
});

test('cuenta regresos y no afirma coincidencias sin datos suficientes', () => {
  assert.equal(regresos([habito()], [reg(dia(0)), reg(dia(3)), reg(dia(4)), reg(dia(9))]), 2);
  assert.equal(regresos([habito('a', { umbral: 7 })], serie(10, (i) => reg(dia(i * 4)))), 0, 'cumplir dentro del plazo no es volver');
  const habitos = [habito('a'), habito('b')];
  assert.equal(pareja(habitos, [reg(dia(0)), reg(dia(0), 'completo', 'b')], dia(5)), null);
  const juntos = serie(60, (i) => (i % 2 ? [reg(dia(i)), reg(dia(i), 'minimo', 'b')] : null));
  assert.ok(pareja(habitos, juntos, dia(60)).salto > 0.9);
  assert.deepEqual(observaciones({ habitos: [habito()], registros: [] }, dia(1)), []);
  assert.ok(observaciones({ habitos, registros: juntos }, dia(60)).length >= 3);
});

test('el recuerdo también puede ser una línea del día', () => {
  const r = D.recuerdo([], dia(30), [{ fecha: dia(0), texto: 'llovió' }]);
  assert.deepEqual([r.nota, r.habito], ['llovió', null]);
});
