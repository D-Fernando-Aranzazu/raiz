import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fechas.js';
import * as D from '../js/dominio.js';

const plan = { nombre: 'Leer', si: 'termino de almorzar', entonces: 'leo 2 páginas', minima: '2 páginas', completa: '10 páginas', porque: '', dias: [0, 1, 2, 3, 4, 5, 6], umbral: 2 };
const habito = (cambios = {}, hoy = '2026-01-05') =>
  D.crearHabito({ ...plan, ...cambios }, { id: 'a', hoy, ranura: 0 });
const reg = (fecha, estado = 'completo', nota = '', habitoId = 'a') =>
  ({ clave: D.clave(habitoId, fecha), habito: habitoId, fecha, estado, nota, hecho: '', editado: 1 });
const idx = (...r) => D.indexar(r);

test('fechas: semana, mes bisiesto y corte del día', () => {
  assert.equal(F.sumar('2026-02-28', 1), '2026-03-01');
  assert.equal(F.lunesDe('2026-01-04'), '2025-12-29'); // domingo
  assert.equal(F.diasDelMes('2028-02').length, 29);
  assert.equal(F.moverMes('2026-01', -1), '2025-12');
  assert.equal(F.diaDe(new Date(2026, 0, 7, 1, 30), 3), '2026-01-06');
  assert.equal(F.diaDe(new Date(2026, 0, 7, 3, 0), 3), '2026-01-07');
  assert.equal(F.esFecha('2026-02-30'), false);
  assert.equal(F.rangoSemana('2026-12-14'), '14 al 20 de diciembre');
  assert.equal(F.rangoSemana('2026-12-28'), '28 de diciembre al 3 de enero');
});

test('el plan si-entonces es obligatorio y no repite las palabras', () => {
  const { errores } = D.validarPlan({ nombre: 'Leer', si: '  ', entonces: '', dias: [] });
  assert.deepEqual(Object.keys(errores).sort(), ['completa', 'dias', 'entonces', 'minima', 'si']);
  const { valores } = D.validarPlan({ ...plan, si: 'Si termino de almorzar,', entonces: 'entonces leo 2 páginas.' });
  assert.equal(D.frasePlan(valores), 'Si termino de almorzar, entonces leo 2 páginas.');
  assert.equal(D.limpiarSi('siento sueño'), 'siento sueño');
});

test('reconoce una hora fija como señal', () => {
  for (const t of ['son las 7:00', 'llego a las 8', 'dan las 6 pm']) assert.ok(D.pareceHora(t), t);
  for (const t of ['termino de almorzar', 'leo 2 páginas a la mañana']) assert.ok(!D.pareceHora(t), t);
});

test('nunca dos seguidos: un día perdido calla, dos avisan', () => {
  const h = habito();
  assert.equal(D.aviso(h, idx(reg('2026-01-10')), '2026-01-12'), null);
  assert.equal(D.aviso(h, idx(reg('2026-01-10')), '2026-01-13').dias, 2);
  assert.equal(D.aviso(h, idx(reg('2026-01-10', 'minimo')), '2026-01-12'), null, 'la mínima cuenta');
  assert.equal(D.aviso(h, idx(reg('2026-01-10'), reg('2026-01-13', 'no')), '2026-01-13'), null, 'ya respondió hoy');
  assert.equal(D.aviso(h, idx(), '2026-01-06'), null, 'recién creado');
});

test('en días fijos solo cuentan los días previstos', () => {
  const h = habito({ dias: [1, 3, 5] }); // lunes, miércoles, viernes
  const i = idx(reg('2026-01-05'));
  assert.equal(D.aviso(h, i, '2026-01-09'), null); // solo faltó el miércoles
  assert.equal(D.aviso(h, i, '2026-01-10'), null); // sábado: no toca
  assert.equal(D.aviso(h, i, '2026-01-12').dias, 2);
});

test('"cuando pueda" respeta su propio plazo', () => {
  const h = habito({ dias: null, umbral: 7 });
  assert.equal(D.aviso(h, idx(reg('2026-01-05')), '2026-01-12'), null);
  assert.ok(D.aviso(h, idx(reg('2026-01-05')), '2026-01-13'));
});

test('una pausa y un cambio de días no crean faltas en el pasado', () => {
  let h = D.pausar(habito(), '2026-01-07');
  assert.equal(D.aplica(h, '2026-01-10'), false);
  h = D.reanudar(h, '2026-01-20');
  assert.equal(D.faltasSeguidas(h, idx(reg('2026-01-06')), '2026-01-21'), 1);
  const m = D.editarHabito(habito({ dias: [1] }), { ...plan }, '2026-01-10');
  assert.equal(D.faltasSeguidas(m, idx(reg('2026-01-05')), '2026-01-11'), 1);
  assert.equal(D.aplica(m, '2026-01-07'), false);
});

test('las hojas se secan despacio, con tope, y reverdecen al volver', () => {
  const h = habito();
  const r = reg('2026-01-05');
  assert.equal(D.sequedad(h, idx(r), '2026-01-08'), 0);
  assert.ok(D.sequedad(h, idx(r), '2026-01-10') > 0);
  assert.equal(D.sequedad(h, idx(r), '2026-12-31'), 0.75);
  const vuelve = D.sequedad(h, idx(r, reg('2026-12-31', 'minimo')), '2026-12-31');
  assert.equal(vuelve, 0.5);
  const honesto = ['06', '07', '08', '09', '10'].map((d) => reg(`2026-01-${d}`, 'no'));
  assert.equal(D.sequedad(h, idx(r, ...honesto), '2026-01-11'), 0, '«No hoy» no seca');
});

test('avisos futuros para el service worker', () => {
  const [a] = D.proximosAvisos([habito()], idx(reg('2026-01-06')), '2026-01-06');
  assert.equal(a.fecha, '2026-01-09');
  assert.match(a.texto, /Van dos días sin Leer. Hoy basta con: 2 páginas/);
  assert.deepEqual(D.proximosAvisos([D.pausar(habito(), '2026-01-06')], idx(), '2026-01-06'), []);
});

test('promedio por día usa solo semanas completas', () => {
  const r = [reg('2026-01-05'), reg('2026-01-12'), reg('2026-01-13', 'no'), reg('2026-01-19')];
  assert.equal(D.promedioPorDia(r, '2026-01-14'), null);
  const p = D.promedioPorDia(r, '2026-01-20');
  assert.equal(p.semanas, 2);
  assert.equal(p.promedios[1], 1);
  assert.equal(p.promedios[2], 0);
});

test('tendencias pone primero lo que se cae', () => {
  const a = habito();
  const b = { ...habito(), id: 'b' };
  const r = [];
  for (let i = 1; i <= 56; i++) {
    const f = F.sumar('2026-03-31', -i);
    if (i > 28) r.push(reg(f));
    r.push(reg(f, 'minimo', '', 'b'));
  }
  const t = D.tendencias([b, a], D.indexar(r), '2026-03-31');
  assert.deepEqual(t.map((x) => [x.habito.id, x.rumbo]), [['a', 'cae'], ['b', 'igual']]);
  assert.deepEqual(t[0].ahora, { previstos: 28, cumplidos: 0 });
});

test('la revisión se ofrece domingo, lunes y martes, y luego se deja pasar', () => {
  const r = [reg('2026-01-07')];
  assert.equal(D.revisionPendiente([], r, '2026-01-10'), null);
  assert.equal(D.revisionPendiente([], r, '2026-01-11'), '2026-01-05');
  assert.equal(D.revisionPendiente([], r, '2026-01-13'), '2026-01-05');
  assert.equal(D.revisionPendiente([], r, '2026-01-14'), null);
  assert.equal(D.revisionPendiente([{ semana: '2026-01-05' }], r, '2026-01-11'), null);
  assert.equal(D.revisionPendiente([], [], '2026-01-11'), null);
});

test('el respaldo se recuerda cada semana y se puede posponer', () => {
  const r = [reg('2026-01-05')];
  assert.equal(D.tocaRespaldo({}, r, '2026-01-11'), false);
  assert.equal(D.tocaRespaldo({}, r, '2026-01-12'), true);
  assert.equal(D.tocaRespaldo({ posponerRespaldo: '2026-01-14' }, r, '2026-01-12'), false);
  assert.equal(D.tocaRespaldo({ ultimoRespaldo: '2026-01-12' }, r, '2026-01-18'), false);
});

test('exportar e importar devuelve lo mismo', () => {
  const datos = { habitos: [{ ...habito(), editado: 5 }], registros: [reg('2026-01-05', 'no', 'turno doble')], revisiones: [{ semana: '2026-01-05', funciono: 'a', noFunciono: 'b', ajuste: 'c', editado: 3 }], lineas: [{ fecha: '2026-01-05', texto: 'llovió', editado: 4 }] };
  const { omitidos, ...vuelta } = D.leerCopia(JSON.stringify(D.armarCopia(datos, 'x')));
  assert.deepEqual(vuelta, datos);
  assert.equal(omitidos, 0);
  // Una copia de la versión 1, sin los campos nuevos, sigue sirviendo.
  const vieja = { ...D.armarCopia(datos, 'x') };
  delete vieja.lineas;
  vieja.habitos = vieja.habitos.map(({ porque, ...h }) => h);
  vieja.registros = vieja.registros.map(({ hecho, ...r }) => r);
  assert.deepEqual(D.leerCopia(JSON.stringify(vieja)).lineas, []);
  assert.equal(D.leerCopia(JSON.stringify(vieja)).registros.length, 1);
});

test('importar rechaza archivos ajenos o dañados', () => {
  assert.throws(() => D.leerCopia('hola'), /JSON válido/);
  assert.throws(() => D.leerCopia('{"a":1}'), /no es una copia/);
  assert.throws(() => D.leerCopia('{"app":"raiz","version":9,"habitos":[],"registros":[]}'), /más nueva/);
  assert.throws(() => D.leerCopia('{"app":"raiz","version":1,"habitos":[{}],"registros":[]}'), /dañado/);
  const c = D.leerCopia(JSON.stringify({ app: 'raiz', version: 1, habitos: [habito()], registros: [reg('2026-99-99'), { ...reg('2026-01-05'), habito: 'z' }] }));
  assert.equal(c.omitidos, 2);
});

test('combinar conserva lo más reciente y no repite ramas', () => {
  const a = { habitos: [habito()], registros: [{ ...reg('2026-01-05'), editado: 5 }], revisiones: [] };
  const b = { habitos: [{ ...habito(), id: 'b' }], registros: [{ ...reg('2026-01-05', 'no'), editado: 2 }, reg('2026-01-06')], revisiones: [] };
  const c = D.combinar(a, b);
  assert.deepEqual(c.habitos.map((h) => h.ranura), [0, 1]);
  assert.equal(c.registros.length, 2);
  assert.equal(c.registros[0].estado, 'completo');
});

test('el recuerdo sale de notas de hace al menos una semana', () => {
  assert.equal(D.recuerdo([reg('2026-01-10', 'completo', 'hoy')], '2026-01-12'), null);
  const r = [reg('2026-01-01', 'completo', 'x'), reg('2026-01-05', 'completo', 'siete')];
  assert.equal(D.recuerdo(r, '2026-01-12').nota, 'siete');
  assert.equal(D.recuerdo([reg('2026-01-05', 'no', 'cansado')], '2026-01-12'), null, 'solo días cumplidos');
});

test('una ausencia se avisa una sola vez, aunque se use la app a diario', () => {
  const b = { ...habito(), id: 'b' };
  const r = [reg('2026-01-05')];
  const llaves = new Set();
  for (let i = 1; i < 12; i++) {
    const hoy = F.sumar('2026-01-05', i);
    r.push(reg(hoy, 'minimo', '', 'b'));
    for (const a of D.proximosAvisos([habito(), b], idx(...r), hoy)) if (a.fecha <= hoy) llaves.add(`${a.habito}|${a.ausencia}`);
  }
  assert.deepEqual([...llaves], ['a|2026-01-05']);
});

test('empezar un jueves no inventa días flojos', () => {
  const h = { ...habito(), creado: '2026-01-01' }; // jueves
  const r = Array.from({ length: 40 }, (_, i) => reg(F.sumar('2026-01-01', i)));
  const p = D.promedioPorDia(r, '2026-02-10');
  assert.deepEqual(p.promedios, Array(7).fill(1));
  assert.equal(D.diaFirme([h], r, '2026-02-10'), null);
  const soloLunes = Array.from({ length: 8 }, (_, i) => reg(F.sumar('2026-01-05', i * 7)));
  assert.equal(D.diaFirme([h], soloLunes, '2026-03-02').dia, 1);
});

test('estuve fuera: esos días no son faltas ni secan', () => {
  const r = idx(reg('2026-01-05'));
  assert.ok(D.aviso(habito(), r, '2026-01-20'));
  const [h] = D.estuveFuera([habito()], r, '2026-01-20');
  assert.deepEqual(h.pausas.at(-1), { desde: '2026-01-06', hasta: '2026-01-20' });
  assert.equal(D.aviso(h, r, '2026-01-20'), null);
  assert.equal(D.sequedad(h, r, '2026-01-20'), 0);
  assert.ok(D.existe(h, '2026-01-20'));
});

test('el aviso no dice «dos días» si fueron dos semanas', () => {
  const domingos = { ...habito(), creado: '2026-01-04', horarios: [{ desde: '2026-01-04', dias: [0] }] };
  const a = D.aviso(domingos, idx(reg('2026-01-04')), '2026-01-25');
  assert.match(D.textoAviso(a), /^Las dos últimas veces no salió Leer\./);
});

test('al combinar gana el plan editado más tarde', () => {
  const vacio = { registros: [], revisiones: [], lineas: [] };
  const viejo = { ...habito(), editado: 1 };
  const nuevo = { ...habito(), nombre: 'Leer mejor', editado: 2 };
  assert.equal(D.combinar({ habitos: [viejo], ...vacio }, { habitos: [nuevo], ...vacio }).habitos[0].nombre, 'Leer mejor');
  assert.equal(D.combinar({ habitos: [nuevo], ...vacio }, { habitos: [viejo], ...vacio }).habitos[0].nombre, 'Leer mejor');
});

test('un hábito ocasional que se deja se nota, y uno más o uno menos no', () => {
  const tio = { ...habito({ dias: null, umbral: 7 }, '2026-01-05'), id: 'a' };
  const hoy = '2026-04-06';
  const veces = (...dias) => D.indexar(dias.map((n) => reg(F.sumar(hoy, -n))));
  assert.equal(D.tendencias([tio], veces(30, 37, 44, 51), hoy)[0].rumbo, 'cae');
  assert.equal(D.tendencias([tio], veces(3, 10, 17, 24, 40), hoy)[0].rumbo, 'sube');
  assert.equal(D.tendencias([tio], veces(3, 10, 17, 30, 37, 44, 51), hoy)[0].rumbo, 'igual');
});

test('en el calendario, lo ocasional suma si se hizo y no resta si no', () => {
  const diario = habito({ dias: null });
  const tio = { ...habito({ dias: null, umbral: 7 }), id: 'b' };
  const ver = (...r) => { const { previstos, cumplidos } = D.resumenDia([diario, tio], idx(...r), '2026-01-08'); return [cumplidos, previstos]; };
  assert.deepEqual(ver(reg('2026-01-08')), [1, 1]);
  assert.deepEqual(ver(reg('2026-01-08'), reg('2026-01-08', 'minimo', '', 'b')), [2, 2]);
  assert.deepEqual(ver(reg('2026-01-08', 'no', '', 'b')), [0, 1]);
});

test('el aviso sabe cuál fue el último día en que tocaba', () => {
  assert.equal(D.aviso(habito(), idx(reg('2026-01-10')), '2026-01-13').falto, '2026-01-12');
  assert.equal(D.aviso(habito({ dias: [1, 3, 5] }), idx(reg('2026-01-05')), '2026-01-12').falto, '2026-01-09');
});

test('la copia dice de qué día es, y si no lo dice no se inventa', () => {
  assert.equal(D.diaDeCopia(JSON.stringify({ exportado: new Date(2026, 0, 9, 22).toISOString() })), '2026-01-09');
  assert.equal(D.diaDeCopia('{}'), null);
  assert.equal(D.diaDeCopia('{"exportado":"ayer"}'), null);
});
