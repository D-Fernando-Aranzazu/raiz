// Revisión del domingo: tres preguntas. El borrador se guarda mientras se escribe.
import * as D from '../dominio.js';
import { ajustar, datos, guardarRevision, hoy as diaActual } from '../estado.js';
import { diaSemana, fechaLarga, nombreDia, nombreMes, rangoSemana, semanaDe, sumar } from '../fechas.js';
import { avisar, h, mayuscula } from '../ui.js';

const PREGUNTAS = [
  ['funciono', '¿Qué funcionó?', 'Aunque sea una sola cosa.'],
  ['noFunciono', '¿Qué no?', 'Describe qué pasó, sin regaños.'],
  ['ajuste', '¿Qué ajusto?', 'Un cambio pequeño para esta semana.'],
];

/** Un borrador por semana: empezar otra revisión no borra la que quedó a medias. */
const borradores = () => datos.meta.borradores ?? (datos.meta.borrador ? { [datos.meta.borrador.semana]: datos.meta.borrador } : {});
const guardarBorrador = (semana, b) => {
  const { [semana]: _, ...otros } = borradores();
  return ajustar('borradores', b ? { ...otros, [semana]: b } : otros, false);
};
const conAlgo = (r) => PREGUNTAS.some(([k]) => r?.[k]);

export function vistaRevision({ parametros, ir }) {
  const hoy = diaActual();
  const pedida = parametros.get('semana');
  const actual = D.semanaARevisar(datos.revisiones, datos.registros, hoy);
  const semana = pedida && (datos.revisiones.some((r) => r.semana === pedida) || borradores()[pedida]) ? pedida : actual;
  const guardada = datos.revisiones.find((r) => r.semana === semana);
  const base = borradores()[semana] ?? guardada ?? {};

  const campos = PREGUNTAS.map(([clave, , pista]) => h('textarea', {
    id: `r-${clave}`, name: clave, class: 'propio', rows: 2, maxlength: 2000, placeholder: pista,
    value: base[clave] ?? '', oninput: () => { const b = leer(); guardarBorrador(semana, conAlgo(b) || guardada ? b : null); },
  }));
  const leer = () => ({ semana, ...Object.fromEntries(campos.map((c) => [c.name, c.value.trim()])) });

  const formulario = h('form', {
    class: 'formulario', onsubmit: async (e) => {
      e.preventDefault();
      const r = leer();
      if (!conAlgo(r)) {
        avisar('Responde al menos una de las tres.');
        return campos[0].focus();
      }
      await guardarRevision({ ...r, editado: Date.now() });
      await guardarBorrador(semana, null);
      avisar(guardada ? 'Cambios guardados.' : 'Revisión guardada. Dejó una flor en tu árbol.');
      ir('#arbol');
    },
  },
  PREGUNTAS.map(([clave, texto], i) => h('div', { class: 'campo pregunta' }, h('label', { for: `r-${clave}` }, texto), campos[i])),
  h('div', { class: 'acciones' }, h('button', { class: 'boton principal' }, guardada ? 'Guardar cambios' : 'Guardar revisión')));

  const anteriores = datos.revisiones.filter((r) => r.semana !== semana).sort((a, b) => b.semana.localeCompare(a.semana));
  const previa = anteriores.find((r) => r.semana < semana && r.ajuste);
  const aMedias = Object.values(borradores()).find((b) => b.semana !== semana && conAlgo(b));
  return {
    nodo: h('div', { class: 'pantalla texto' },
      h('h1', {}, 'Revisión'),
      h('p', { class: 'nota' }, `Semana del ${rangoSemana(semana)}.`, semana !== actual && [' ', h('a', { href: '#revision' }, 'Ir a la actual')]),
      aMedias && h('p', { class: 'recado' }, `Dejaste a medias la del ${rangoSemana(aMedias.semana)}. `, h('a', { href: `#revision?semana=${aMedias.semana}` }, 'Seguirla')),
      previa && h('p', { class: 'decidiste' }, 'La vez pasada decidiste: ', h('q', { class: 'propio' }, previa.ajuste)),
      resumen(semana, hoy), lineasDe(semana), formulario,
      anteriores.length > 0 && h('section', {}, h('h2', {}, 'Las anteriores'), anteriores.map((r) =>
        h('details', { class: 'plegado' }, h('summary', {}, `Semana del ${rangoSemana(r.semana)}`),
          h('dl', { class: 'respuestas' }, PREGUNTAS.filter(([k]) => r[k]).map(([k, t]) => [h('dt', {}, t), h('dd', { class: 'propio' }, r[k])])),
          h('a', { class: 'editar-revision', href: `#revision?semana=${r.semana}` }, 'Editar')))),
      diario(hoy)),
  };
}

/** Los hechos de la semana por hábito, con sus notas, para no responder de memoria. */
function resumen(semana, hoy) {
  const dias = semanaDe(semana).filter((f) => f <= hoy);
  const filas = datos.habitos.map((x) => {
    const rs = dias.map((f) => datos.indice.get(D.clave(x.id, f))).filter(Boolean);
    if (!rs.length && !dias.some((f) => D.aplica(x, f))) return null;
    const n = (e) => rs.filter((r) => r.estado === e).length;
    const partes = [[n('completo'), 'completo', 'completos'], [n('minimo'), 'mínimo', 'mínimos'], [n('no'), 'no hoy', 'no hoy']]
      .filter(([c]) => c).map(([c, uno, varios]) => `${c} ${c === 1 ? uno : varios}`);
    const notas = rs.filter((r) => r.nota);
    return h('li', {}, h('div', { class: 'fila' }, h('strong', {}, h('a', { href: `#rama/${encodeURIComponent(x.id)}` }, x.nombre)), h('span', {}, partes.join(', ') || 'sin marcar')),
      notas.length > 0 && h('ul', { class: 'razones' }, notas.map((r) => h('li', {}, h('q', { class: 'propio' }, r.nota), ' ', h('small', {}, nombreDia(diaSemana(r.fecha)))))));
  }).filter(Boolean);
  return filas.length ? h('ul', { class: 'resumen' }, filas) : null;
}

const listaLineas = (lineas) => h('ul', { class: 'lineas' }, lineas.map((l) =>
  h('li', {}, h('a', { href: `#hoy?dia=${l.fecha}` }, mayuscula(fechaLarga(l.fecha))), h('p', { class: 'propio' }, l.texto))));

/** Lo que escribiste esos días. Si es mucho, se pliega. */
function lineasDe(semana) {
  const fin = sumar(semana, 6);
  const lineas = datos.lineas.filter((l) => l.texto && l.fecha >= semana && l.fecha <= fin).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!lineas.length) return null;
  return lineas.length <= 3 ? listaLineas(lineas)
    : h('details', { class: 'plegado', id: 'lineas-semana' }, h('summary', {}, `Tus ${lineas.length} líneas de esos días`), listaLineas(lineas));
}

/** Todas tus líneas del día, como un diario corto. */
function diario(hoy) {
  const meses = new Map();
  for (const l of [...datos.lineas].filter((x) => x.texto).sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    const mes = l.fecha.slice(0, 7);
    meses.set(mes, [...(meses.get(mes) ?? []), l]);
  }
  if (!meses.size) return null;
  return h('section', {}, h('h2', {}, 'Tus líneas'), [...meses].map(([mes, lineas]) => (mes === hoy.slice(0, 7) ? listaLineas(lineas)
    : h('details', { class: 'plegado', id: `lineas-${mes}` }, h('summary', {}, mayuscula(nombreMes(mes))), listaLineas(lineas)))));
}
