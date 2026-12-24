// Una rama por dentro: lo que llevas hecho, el último semestre y tus notas.
import * as D from '../dominio.js';
import { datos, hoy as diaActual } from '../estado.js';
import { contarHojas, crearEscena } from '../escena.js';
import { SEMANA, fechaLarga, fechaCorta, inicialDia, lunesDe, sumar } from '../fechas.js';
import { loHecho, regresos, totalDe } from '../miradas.js';
import { h, icono } from '../ui.js';
import { contarTocado } from './hoy.js';

const SEMANAS = 26;
const DICHO = { completo: 'completo', minimo: 'mínimo', no: 'no hoy' };

export function vistaRama({ id, origen }) {
  const hoy = diaActual();
  const x = datos.habitos.find((y) => y.id === id);
  if (!x) return { nodo: h('div', { class: 'pantalla texto' }, h('h1', {}, 'Esa rama ya no existe'), h('a', { class: 'boton', href: '#hoy' }, 'Ir a Hoy')) };

  const propios = datos.registros.filter((r) => r.habito === x.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const hojas = propios.filter(D.cumplido);
  const total = totalDe(x, propios);
  const vueltas = regresos([x], datos.registros);
  const pausada = D.enPausa(x, hoy);
  const seco = D.sequedad(x, datos.indice, hoy);

  const pie = h('p', { class: 'pie-escena', 'aria-live': 'polite' }, `${contarHojas(hojas.length)}, ${pausada ? 'en pausa' : D.estadoRama(seco)}`);
  const escena = crearEscena({ alTocar: (cosa) => { const t = contarTocado(cosa, hoy); if (t) pie.replaceChildren(...t.filter(Boolean)); } });
  escena.mostrar(datos, hoy, { resaltar: x.id, sinVisitas: true });
  escena.nodo.classList.add('corta');
  escena.nodo.prepend(h('header', { class: 'cabecera' }, h('a', { class: 'redondo volver', href: origen, 'aria-label': 'Volver' }, icono('atras')), h('h1', {}, x.nombre)));
  escena.nodo.append(pie);

  const desde = `${fechaCorta(x.creado)}${x.creado.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${x.creado.slice(0, 4)}`}`;
  const conNota = propios.filter((r) => r.nota);
  const nota = (r) => h('li', {}, h('q', { class: 'propio' }, r.nota),
    h('small', {}, `${fechaLarga(r.fecha, { anio: r.fecha.slice(0, 4) !== hoy.slice(0, 4) })}, ${D.cumplido(r) ? loHecho(x, r) : 'no hoy'}`));

  return {
    nodo: h('div', { class: 'pantalla-rama' }, escena.nodo,
      h('div', { class: 'pantalla texto' },
        total ? h('p', { class: 'total' }, h('span', {}, 'Al menos'), ` ${total}`, h('span', {}, ` desde el ${desde}.`))
          : h('p', { class: 'nota' }, hojas.length ? `Desde el ${desde}.` : 'Esta rama espera su primera hoja.'),
        vueltas > 0 && h('p', {}, vueltas === 1 ? 'Has vuelto una vez después de una pausa larga.' : `Has vuelto ${vueltas} veces después de una pausa larga.`),
        h('p', { class: 'propio plan' }, D.frasePlan(x)),
        x.porque ? h('p', { class: 'porque' }, 'Lo haces por esto: ', h('q', { class: 'propio' }, x.porque)) : null,
        h('div', { class: 'acciones' },
          !pausada && h('a', { class: 'boton principal', href: `#momento/${encodeURIComponent(x.id)}` }, 'Empezar un momento'),
          h('a', { class: 'boton', href: `#habito/${encodeURIComponent(x.id)}` }, x.porque ? 'Editar plan' : 'Editar plan y tu porqué')),
        semestre(x, hoy),
        conNota.length > 0 && h('section', {}, h('h2', {}, 'Lo que escribiste'),
          h('ul', { class: 'razones' }, conNota.slice(0, 8).map(nota)),
          conNota.length > 8 && h('details', { class: 'plegado', id: 'mas-notas' }, h('summary', {}, `Ver las otras ${conNota.length - 8}`), h('ul', { class: 'razones' }, conNota.slice(8).map(nota)))))),
  };
}

/** Últimas 26 semanas: una columna por semana, un punto por día. */
function semestre(x, hoy) {
  const inicio = sumar(lunesDe(hoy), -7 * (SEMANAS - 1));
  let cumplidos = 0;
  const celdas = [];
  for (let s = 0; s < SEMANAS; s++) {
    for (let d = 0; d < 7; d++) {
      const f = sumar(inicio, s * 7 + d);
      const estado = datos.indice.get(D.clave(x.id, f))?.estado;
      if (estado === 'completo' || estado === 'minimo') cumplidos++;
      const clase = estado ?? (f > hoy || !D.aplica(x, f) ? 'fuera' : 'nada');
      celdas.push(h('i', { class: `celda ${clase}`, title: f > hoy ? null : `${fechaLarga(f)}: ${estado ? DICHO[estado] : 'sin marcar'}` }));
    }
  }
  return h('section', {}, h('h2', {}, 'Tu semestre'),
    h('div', { class: 'semestre' },
      h('div', { class: 'eje', 'aria-hidden': 'true' }, SEMANA.map((n, i) => h('span', {}, i % 2 ? '' : inicialDia(n)))),
      h('div', { class: 'rejilla', role: 'img', 'aria-label': `${cumplidos} días cumplidos en las últimas ${SEMANAS} semanas` }, celdas)),
    h('p', { class: 'leyenda' }, h('span', {}, `Del ${fechaCorta(inicio)} a hoy`), [['completo', 'Completo'], ['minimo', 'Mínimo'], ['no', 'No hoy']].map(([e, t]) => h('span', {}, h('i', { class: `celda ${e}` }), t))));
}
