import test from 'node:test';
import assert from 'node:assert/strict';
import { dibujarArbol, masCercana, modelarArbol } from '../js/arbol.js';
import { arbolDeEjemplo } from '../js/ejemplo.js';
import { clave, crearHabito, pausar } from '../js/dominio.js';
import { sumar } from '../js/fechas.js';

const hoy = '2026-06-30';
const h = crearHabito({ nombre: 'Leer', si: 'a', entonces: 'b', minima: 'c', completa: 'd', umbral: 2, dias: null }, { id: 'a', hoy: '2026-01-01', ranura: 0 });
const reg = (fecha, estado) => ({ clave: clave('a', fecha), habito: 'a', fecha, estado, nota: '', editado: 1 });
const modelo = (registros, revisiones = [], hasta = hoy) => modelarArbol({ habitos: [h], registros, revisiones }, hasta);

test('mismos datos, mismo árbol', () => {
  const d = arbolDeEjemplo(hoy);
  assert.equal(dibujarArbol(modelarArbol(d, hoy)), dibujarArbol(modelarArbol(d, hoy)));
});

test('completo hace crecer más que mínimo, y "No hoy" solo las raíces', () => {
  const [c, m, n] = ['completo', 'minimo', 'no'].map((e) => modelo([reg('2026-01-01', e)]));
  assert.ok(c.ramas[0].puntos > m.ramas[0].puntos && m.ramas[0].puntos > 0);
  assert.ok(c.ramas[0].hojas[0].tam > m.ramas[0].hojas[0].tam);
  assert.equal(n.hojas, 0);
  assert.ok(n.raices.length > 0);
});

test('abandonar seca pero nunca quita hojas ni encoge ramas', () => {
  const r = Array.from({ length: 30 }, (_, i) => reg(sumar('2026-01-01', i), 'completo'));
  const antes = modelo(r, [], '2026-01-30');
  const despues = modelo(r, [], '2027-01-30');
  assert.equal(antes.ramas[0].seco, 0);
  assert.equal(despues.ramas[0].seco, 0.75);
  assert.equal(despues.hojas, antes.hojas);
  assert.equal(despues.ramas[0].madera, antes.ramas[0].madera);
});

test('una hoja nueva no mueve de ramita a las anteriores', () => {
  const r = Array.from({ length: 40 }, (_, i) => reg(sumar('2026-01-01', i), i % 3 ? 'minimo' : 'completo'));
  const a = modelo(r.slice(0, 39), [], '2026-02-09').ramas[0].hojas;
  const b = modelo(r, [], '2026-02-09').ramas[0].hojas;
  a.forEach((x, i) => assert.ok(Math.hypot(x.x - b[i].x, x.y - b[i].y) < 4, `hoja ${i}`));
});

test('al pasar los días nada salta: ni hojas de lugar, ni flores de ramita', () => {
  const d = arbolDeEjemplo(hoy);
  let antes = null;
  for (let n = 300; n >= 0; n -= 1) {
    const m = modelarArbol(d, sumar(hoy, -n));
    const lugares = new Map([...m.ramas.flatMap((r) => r.hojas).map((x) => [x.clave, x]), ...m.flores.map((f) => [f.semana, f])]);
    for (const [k, p] of lugares) {
      const q = antes?.get(k);
      if (q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 5, `${k}, a ${n} días`);
    }
    antes = lugares;
  }
});

test('cada hoja tiene su nudo: ninguna queda justo encima de otra de su rama', () => {
  for (const r of modelarArbol(arbolDeEjemplo(hoy), hoy).ramas) {
    assert.ok(new Set(r.hojas.map((x) => `${x.x} ${x.y}`)).size > r.hojas.length * 0.97, r.id);
  }
});

test('una rama por hábito, también en pausa; una flor por revisión', () => {
  const m = modelarArbol({ habitos: [h, { ...pausar(h, hoy), id: 'b', ranura: 1 }], registros: [], revisiones: [{ semana: '2026-06-22' }] }, hoy);
  assert.equal(m.ramas.length, 2);
  assert.equal(m.ramas[1].pausada, true);
  assert.equal(modelo([reg('2026-01-01', 'completo')], [{ semana: '2026-06-22' }]).flores.length, 1);
});

test('todo cabe en la vista, con números válidos, aun con 14 hábitos y tres años', () => {
  const d = arbolDeEjemplo(hoy, 1095);
  for (let i = 6; i < 14; i++) d.habitos.push({ ...d.habitos[0], id: `x${i}`, ranura: i });
  const m = modelarArbol(d, hoy);
  const [x, y, w, a] = m.vista;
  for (const hoja of m.ramas.flatMap((r) => r.hojas)) {
    assert.ok(hoja.x > x && hoja.x < x + w && hoja.y > y && hoja.y < y + a);
  }
  assert.doesNotMatch(dibujarArbol(m), /NaN|undefined|Infinity/);
  assert.doesNotMatch(dibujarArbol(modelarArbol({ habitos: [], registros: [], revisiones: [] }, hoy)), /NaN|undefined/);
});

test('las aves posadas y las luciérnagas se dibujan y se pueden tocar', () => {
  const d = arbolDeEjemplo(hoy);
  d.lineas = [{ fecha: '2026-06-01', texto: '<b>hola</b>', editado: 1 }];
  const m = modelarArbol(d, hoy);
  assert.equal(m.visitas.length, 3);
  const [v] = m.visitas;
  assert.equal(masCercana(m, v.x, v.y - 8 * v.escala, 20).visita.id, v.id);
  const [l] = m.luces;
  m.visitas = [];
  assert.equal(masCercana(m, l.x, l.y, 20, true).luz.fecha, '2026-06-01');
  assert.doesNotMatch(dibujarArbol(m, { noche: false }), /luces/);
  assert.match(dibujarArbol(m, { noche: true }), /luces/);
  assert.doesNotMatch(dibujarArbol(m, { noche: true }), /hola/, 'nunca texto de la persona en el SVG');
});

test('tocar cerca de una hoja la encuentra; lejos, no', () => {
  const m = { ...modelo([reg('2026-01-01', 'completo')]), visitas: [] };
  const [hoja] = m.ramas[0].hojas;
  assert.equal(masCercana(m, hoja.x, hoja.y, 20).hoja.clave, hoja.clave);
  assert.equal(masCercana(m, 0, 0, 20), null);
});
