// Revisión del domingo: tres preguntas. El borrador se guarda mientras se escribe.
import * as D from '../dominio.js';
import { ajustar, datos, guardarRevision, hoy as diaActual } from '../estado.js';
import { rangoSemana, semanaDe } from '../fechas.js';
import { avisar, h } from '../ui.js';

const PREGUNTAS = [
  ['funciono', '¿Qué funcionó?', 'Aunque sea una sola cosa.'],
  ['noFunciono', '¿Qué no?', 'Describe qué pasó, sin regaños.'],
  ['ajuste', '¿Qué ajusto?', 'Un cambio pequeño para esta semana.'],
];

export function vistaRevision({ parametros, ir }) {
  const hoy = diaActual();
  const pedida = parametros.get('semana');
  const semana = pedida && datos.revisiones.some((r) => r.semana === pedida)
    ? pedida : D.semanaARevisar(datos.revisiones, datos.registros, hoy);
  const guardada = datos.revisiones.find((r) => r.semana === semana);
  const borrador = datos.meta.borrador?.semana === semana ? datos.meta.borrador : null;
  const base = borrador ?? guardada ?? {};

  const campos = PREGUNTAS.map(([clave, , pista]) => h('textarea', {
    id: `r-${clave}`, name: clave, class: 'propio', rows: 2, maxlength: 2000, placeholder: pista,
    value: base[clave] ?? '', oninput: () => ajustar('borrador', leer(), false),
  }));
  const leer = () => ({ semana, ...Object.fromEntries(campos.map((c) => [c.name, c.value.trim()])) });

  const formulario = h('form', {
    class: 'formulario', onsubmit: async (e) => {
      e.preventDefault();
      const r = leer();
      if (!r.funciono && !r.noFunciono && !r.ajuste) {
        avisar('Responde al menos una de las tres.');
        return campos[0].focus();
      }
      await guardarRevision({ ...r, editado: Date.now() });
      await ajustar('borrador', null, false);
      avisar(guardada ? 'Cambios guardados.' : 'Revisión guardada. Dejó una flor en tu árbol.');
      ir('#arbol');
    },
  },
  PREGUNTAS.map(([clave, texto], i) => h('div', { class: 'campo pregunta' }, h('label', { for: `r-${clave}` }, texto), campos[i])),
  h('div', { class: 'acciones' }, h('button', { class: 'boton principal' }, guardada ? 'Guardar cambios' : 'Guardar revisión')));

  const anteriores = datos.revisiones.filter((r) => r.semana !== semana).sort((a, b) => b.semana.localeCompare(a.semana));
  return {
    nodo: h('div', { class: 'pantalla texto' },
      h('h1', {}, 'Revisión'),
      h('p', { class: 'nota' }, `Semana del ${rangoSemana(semana)}.`, pedida && [' ', h('a', { href: '#revision' }, 'Ir a la actual')]),
      resumen(semana, hoy), formulario,
      anteriores.length > 0 && h('section', {}, h('h2', {}, 'Las anteriores'), anteriores.map((r) =>
        h('details', { class: 'plegado' }, h('summary', {}, `Semana del ${rangoSemana(r.semana)}`),
          h('dl', { class: 'respuestas' }, PREGUNTAS.filter(([k]) => r[k]).map(([k, t]) => [h('dt', {}, t), h('dd', { class: 'propio' }, r[k])])),
          h('a', { href: `#revision?semana=${r.semana}` }, 'Editar'))))),
  };
}

/** Los hechos de la semana en una frase por hábito, para no responder de memoria. */
function resumen(semana, hoy) {
  const dias = semanaDe(semana).filter((f) => f <= hoy);
  const filas = datos.habitos.map((x) => {
    const rs = dias.map((f) => datos.indice.get(D.clave(x.id, f))).filter(Boolean);
    if (!rs.length && !dias.some((f) => D.aplica(x, f))) return null;
    const n = (e) => rs.filter((r) => r.estado === e).length;
    const partes = [[n('completo'), 'completo', 'completos'], [n('minimo'), 'mínimo', 'mínimos'], [n('no'), 'no hoy', 'no hoy']]
      .filter(([c]) => c).map(([c, uno, varios]) => `${c} ${c === 1 ? uno : varios}`);
    return h('li', {}, h('strong', {}, x.nombre), h('span', {}, partes.join(', ') || 'sin marcar'));
  }).filter(Boolean);
  return filas.length ? h('ul', { class: 'resumen' }, filas) : null;
}
