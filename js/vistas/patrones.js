// Patrones: semana y mes, para ver qué días van mejor y qué se está cayendo.
import * as D from '../dominio.js';
import { datos, hoy as diaActual } from '../estado.js';
import { SEMANA, diaSemana, diasDelMes, esFecha, fechaLarga, inicialDia, moverMes, nombreDia, nombreMes, rangoSemana, semanaDe, sumar } from '../fechas.js';
import { observaciones } from '../miradas.js';
import { h, icono, marca } from '../ui.js';

const DICHO = { completo: 'completo', minimo: 'mínimo', no: 'no hoy' };
const decimal = (n) => n.toLocaleString('es', { maximumFractionDigits: 1 });

export function vistaPatrones({ parametros, ir }) {
  const hoy = diaActual();
  const porMes = parametros.get('ver') === 'mes';
  const nodo = h('div', { class: 'pantalla texto' }, h('h1', {}, 'Patrones'));
  if (!datos.registros.length) {
    nodo.append(h('p', { class: 'vacio' }, 'Aquí verás qué días te va mejor y qué hábitos se caen. Aparece en cuanto marques el primero.'), h('a', { class: 'boton', href: '#hoy' }, 'Ir a Hoy'));
    return { nodo };
  }
  nodo.append(h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Periodo' },
    h('button', { type: 'button', id: 'ver-semana', 'aria-pressed': String(!porMes), onclick: () => ir('#patrones') }, 'Semana'),
    h('button', { type: 'button', id: 'ver-mes', 'aria-pressed': String(porMes), onclick: () => ir('#patrones?ver=mes') }, 'Mes')));
  nodo.append(porMes ? mes(parametros, hoy, ir) : semana(parametros, hoy, ir), notado(hoy) ?? '', mejoresDias(hoy), caidas(hoy) ?? '', razones(hoy) ?? '');
  return { nodo };
}

const pasador = (titulo, antes, despues, ir) => h('div', { class: 'pasador' },
  h('button', { type: 'button', class: 'redondo', id: 'periodo-antes', 'aria-label': 'Anterior', onclick: () => ir(antes) }, icono('atras')),
  h('h2', {}, titulo),
  h('button', { type: 'button', class: 'redondo', id: 'periodo-despues', 'aria-label': 'Siguiente', disabled: !despues, onclick: () => ir(despues) }, icono('adelante')));

function semana(parametros, hoy, ir) {
  const dias = semanaDe(esFecha(parametros.get('de')) ? parametros.get('de') : hoy);
  const siguiente = sumar(dias[0], 7);
  const habitos = datos.habitos.filter((x) => dias.some((f) => D.existe(x, f) || datos.indice.has(D.clave(x.id, f))));
  return h('section', {},
    pasador(rangoSemana(dias[0]), `#patrones?de=${sumar(dias[0], -7)}`, siguiente <= hoy ? `#patrones?de=${siguiente}` : null, ir),
    habitos.length ? h('table', { class: 'semana' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'solo-lector' }, 'Hábito')),
        dias.map((f) => h('th', { scope: 'col', class: f === hoy ? 'es-hoy' : null }, h('abbr', { title: fechaLarga(f) }, inicialDia(diaSemana(f))))))),
      h('tbody', {}, habitos.map((x) => h('tr', {}, h('th', { scope: 'row' }, x.nombre),
        dias.map((f) => {
          const estado = datos.indice.get(D.clave(x.id, f))?.estado;
          const vacio = !estado && (f > hoy || !D.aplica(x, f));
          return h('td', {}, vacio ? null : [marca(estado ?? 'nada'), h('span', { class: 'solo-lector' }, estado ? DICHO[estado] : 'sin marcar')]);
        })))))
      : h('p', { class: 'vacio' }, 'Esa semana aún no tenías hábitos.'),
    h('p', { class: 'leyenda', 'aria-hidden': 'true' }, [['completo', 'Completo'], ['minimo', 'Mínimo'], ['no', 'No hoy'], ['nada', 'Sin marcar']]
      .map(([e, t]) => h('span', {}, marca(e), t))));
}

function mes(parametros, hoy, ir) {
  const m = esFecha(`${parametros.get('mes')}-01`) ? parametros.get('mes') : hoy.slice(0, 7);
  const elegido = datos.habitos.find((x) => x.id === parametros.get('habito'));
  const habitos = elegido ? [elegido] : datos.habitos;
  const enlace = (otro, id = elegido?.id) => `#patrones?ver=mes&mes=${otro}${id ? `&habito=${encodeURIComponent(id)}` : ''}`;
  const siguiente = moverMes(m, 1);
  const dias = diasDelMes(m);
  const huecos = (diaSemana(dias[0]) + 6) % 7;
  return h('section', {},
    pasador(nombreMes(m), enlace(moverMes(m, -1)), siguiente <= hoy.slice(0, 7) ? enlace(siguiente) : null, ir),
    h('p', { class: 'filtro' }, h('label', { for: 'filtro-habito' }, 'Ver '),
      h('select', { id: 'filtro-habito', onchange: (e) => ir(enlace(m, e.target.value)) },
        h('option', { value: '' }, 'todos los hábitos'), datos.habitos.map((x) => h('option', { value: x.id, selected: x === elegido }, x.nombre)))),
    h('div', { class: 'calendario' },
      SEMANA.map((n) => h('span', { class: 'cabeza', 'aria-hidden': 'true' }, inicialDia(n))),
      Array.from({ length: huecos }, () => h('span')),
      dias.map((f) => {
        const numero = String(Number(f.slice(8)));
        if (f > hoy) return h('span', { class: 'fecha futura' }, numero);
        const r = D.resumenDia(habitos, datos.indice, f);
        const nivel = !r.cumplidos ? 0 : Math.max(1, Math.ceil((r.cumplidos / r.previstos) * 3));
        const dicho = `${fechaLarga(f)}: ${r.previstos ? `${r.cumplidos} de ${r.previstos}` : 'nada previsto'}`;
        return h('a', { class: `fecha n${nivel}${f === hoy ? ' es-hoy' : ''}`, href: f === hoy ? '#hoy' : `#hoy?dia=${f}`, title: dicho, 'aria-label': dicho }, numero);
      })),
    h('p', { class: 'leyenda' }, h('span', {}, h('i', { class: 'fecha n0' }), 'Nada'), h('span', {}, h('i', { class: 'fecha n1' }), 'Un poco'),
      h('span', {}, h('i', { class: 'fecha n2' }), 'Más de un tercio'), h('span', {}, h('i', { class: 'fecha n3' }), 'Más de dos tercios')),
    h('p', { class: 'nota' }, 'Toca un día para verlo o corregirlo.'));
}

function notado(hoy) {
  const lista = observaciones(datos, hoy).slice(0, 5);
  return lista.length ? h('section', {}, h('h2', {}, 'Lo que se nota'), h('ul', { class: 'notado' }, lista.map((t) => h('li', {}, t)))) : null;
}

function mejoresDias(hoy) {
  const p = D.promedioPorDia(datos.registros, hoy);
  const seccion = h('section', {}, h('h2', {}, 'Qué días cumples más'));
  if (!p) return h('section', {}, h('h2', {}, 'Qué días cumples más'), h('p', { class: 'vacio' }, 'Aparece cuando tengas dos semanas completas.'));
  const orden = [...SEMANA].sort((a, b) => p.promedios[b] - p.promedios[a]);
  const [alto, bajo] = [orden[0], orden.at(-1)];
  const max = p.promedios[alto];
  if (!max) return h('section', {}, h('h2', {}, 'Qué días cumples más'), h('p', { class: 'vacio' }, 'En las últimas semanas no hay días cumplidos para comparar.'));
  const parejo = max - p.promedios[bajo] < 0.25;
  seccion.append(
    h('p', {}, parejo ? 'Todos los días te va parecido.' : `El ${nombreDia(alto)} es tu día más firme y el ${nombreDia(bajo)} el que más cuesta.`),
    h('div', { class: 'barras', 'aria-hidden': 'true' }, SEMANA.map((n) => {
      const v = p.promedios[n];
      return h('div', { class: 'columna', title: `${nombreDia(n)}: ${decimal(v)} hábitos en promedio` },
        h('span', { class: 'valor' }, !parejo && (n === alto || n === bajo) ? decimal(v) : ''),
        h('span', { class: 'barra-dia', style: `height:${Math.round((v / max) * 88)}px` }),
        h('span', { class: 'cabeza' }, inicialDia(n)));
    })),
    h('p', { class: 'nota' }, `Hábitos cumplidos por día, promedio de ${p.semanas} semanas.`),
    h('details', { class: 'plegado' }, h('summary', {}, 'Ver los números'),
      h('table', { class: 'numeros' }, h('tbody', {}, SEMANA.map((n) => h('tr', {}, h('th', { scope: 'row' }, nombreDia(n)), h('td', {}, decimal(p.promedios[n]))))))));
  return seccion;
}

function caidas(hoy) {
  const RUMBO = { cae: 'Se está cayendo', sube: 'Va mejor', igual: 'Parejo', nuevo: 'Aún es pronto para comparar' };
  const lista = D.tendencias(datos.habitos, datos.indice, hoy).filter((t) => t.ahora.previstos > 0);
  if (!lista.length) return null;
  return h('section', {}, h('h2', {}, 'Cómo va cada hábito'),
    h('p', { class: 'nota' }, 'Últimas cuatro semanas, frente a las cuatro anteriores.'),
    h('ul', { class: 'tendencias' }, lista.map(({ habito, ahora, antes, rumbo }) => {
      const libre = D.esFlexible(habito, hoy);
      const cuenta = (c) => (libre ? `${c.cumplidos} ${c.cumplidos === 1 ? 'día' : 'días'}` : `${c.cumplidos} de ${c.previstos} días`);
      return h('li', {}, h('strong', {}, habito.nombre), h('span', { class: `rumbo ${rumbo}` }, RUMBO[rumbo]),
        h('span', { class: 'detalle' }, `${cuenta(ahora)}${rumbo === 'nuevo' ? '' : `, antes ${cuenta(antes)}`}`),
        rumbo === 'cae' && h('a', { href: `#habito/${encodeURIComponent(habito.id)}` }, 'Ajustar el plan'));
    })));
}

function razones(hoy) {
  const desde = sumar(hoy, -28);
  const lista = datos.registros.filter((r) => r.estado === 'no' && r.nota && r.fecha >= desde)
    .sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);
  if (!lista.length) return null;
  const nombres = new Map(datos.habitos.map((x) => [x.id, x.nombre]));
  return h('section', {}, h('h2', {}, 'Lo que se atravesó'),
    h('ul', { class: 'razones' }, lista.map((r) => h('li', {}, h('q', { class: 'propio' }, r.nota), h('small', {}, `${nombres.get(r.habito)}, ${fechaLarga(r.fecha)}`)))));
}
