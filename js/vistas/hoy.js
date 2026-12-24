// Hoy: el árbol arriba, siempre a la vista, y debajo los hábitos para marcar.
import * as D from '../dominio.js';
import { ajustar, anotar, corte, datos, hoy as diaActual, marcar } from '../estado.js';
import { diaDe, esFecha, fechaCorta, fechaLarga, nombreDia, diaSemana, relativa, sumar } from '../fechas.js';
import { contarHojas, crearEscena } from '../escena.js';
import { IDEAS } from '../ideas.js';
import { h, icono, marca } from '../ui.js';
import { instalacion, exportar } from '../sistema.js';

const OPCIONES = [
  ['completo', 'Completo', (x) => x.completa],
  ['minimo', 'Mínimo', (x) => x.minima],
  ['no', 'No hoy', () => 'y está bien'],
];

/** Texto que describe la hoja o la flor que se tocó. */
export function contarTocado(cosa, hoy) {
  if (cosa?.hoja) {
    const r = datos.indice.get(cosa.hoja.clave);
    const habito = datos.habitos.find((x) => x.id === cosa.hoja.habito);
    if (!r || !habito) return null;
    const cuanto = r.estado === 'completo' ? habito.completa : habito.minima;
    return [`${habito.nombre}, ${relativa(r.fecha, hoy)}: ${cuanto}.`, r.nota && h('q', { class: 'propio' }, r.nota)];
  }
  if (cosa?.flor) {
    const r = datos.revisiones.find((x) => x.semana === cosa.flor.semana);
    if (!r) return null;
    return [`Revisión de la semana del ${fechaCorta(r.semana)}.`,
      (r.funciono || r.ajuste) && h('q', { class: 'propio' }, r.funciono || r.ajuste)];
  }
  return null;
}

export function vistaHoy({ parametros, repintar, ir }) {
  const hoy = diaActual();
  const pedida = parametros.get('dia');
  const fecha = esFecha(pedida) && pedida < hoy ? pedida : hoy;
  const esHoy = fecha === hoy;

  const pie = h('p', { class: 'pie-escena', 'aria-live': 'polite' });
  const escena = crearEscena({
    alTocar: (cosa) => pie.replaceChildren(...[contarTocado(cosa, hoy) ?? textoPie()].flat().filter(Boolean)),
  });
  // El árbol muestra siempre el presente, aunque se esté marcando un día pasado.
  const modelo = escena.mostrar(datos, hoy, { nueva: parametros.nueva });
  const textoPie = () => {
    if (!modelo.hojas) return datos.habitos.length ? 'La primera hoja sale con lo primero que cumplas.' : '';
    if (modelo.hojas === 1) return '1 hoja. Tócala: es un día tuyo.';
    return modelo.hojas < 8 ? `${contarHojas(modelo.hojas)}. Toca una: es un día tuyo.` : contarHojas(modelo.hojas);
  };
  pie.append(textoPie());

  const irADia = (f) => ir(f === hoy ? '#hoy' : `#hoy?dia=${f}`);
  escena.nodo.prepend(h('header', { class: 'cabecera' },
    h('button', { type: 'button', class: 'redondo', id: 'dia-antes', 'aria-label': 'Día anterior', onclick: () => irADia(sumar(fecha, -1)) }, icono('atras')),
    h('h1', {}, esHoy ? fechaLarga(fecha) : relativa(fecha, hoy)),
    h('button', { type: 'button', class: 'redondo', id: 'dia-despues', 'aria-label': 'Día siguiente', disabled: esHoy, onclick: () => irADia(sumar(fecha, 1)) }, icono('adelante')),
    h('a', { class: 'redondo aparte', href: '#ajustes', 'aria-label': 'Ajustes' }, icono('ajustes'))));
  escena.nodo.append(pie);

  const lista = h('div', { class: 'lista' });
  const nodo = h('div', { class: 'pantalla con-escena' }, escena.nodo, lista);

  if (!datos.habitos.length) {
    lista.append(bienvenida());
    return { nodo };
  }

  const visibles = datos.habitos.filter((x) => D.existe(x, fecha) || datos.indice.has(D.clave(x.id, fecha)));
  const tocan = visibles.filter((x) => D.aplica(x, fecha) || datos.indice.has(D.clave(x.id, fecha)));
  const noTocan = visibles.filter((x) => !tocan.includes(x));

  if (!esHoy) lista.append(h('p', { class: 'nota' }, `Estás marcando ${relativa(fecha, hoy) === 'ayer' ? 'ayer' : `el ${fechaLarga(fecha)}`}. `, h('a', { href: '#hoy' }, 'Volver a hoy')));
  else if (hoy !== diaDe(new Date())) {
    lista.append(h('p', { class: 'nota' }, `Ya pasó la medianoche, pero esto aún cuenta como ${nombreDia(diaSemana(hoy))}.`));
  }
  if (esHoy) lista.append(...recados(hoy, repintar));

  const marcarYPintar = async (habito, estado) => {
    const previo = datos.indice.get(D.clave(habito.id, fecha))?.estado;
    const nuevo = previo === estado ? null : estado; // Tocar otra vez lo mismo lo borra.
    await marcar(habito.id, fecha, nuevo);
    if (nuevo && nuevo !== 'no') navigator.vibrate?.(12);
    repintar({ nueva: nuevo ? D.clave(habito.id, fecha) : null });
  };

  lista.append(...tocan.map((x) => fila(x, fecha, esHoy, marcarYPintar)));
  if (!tocan.length) {
    lista.append(h('p', { class: 'vacio' }, visibles.length ? 'Hoy no toca nada. Descansar también es parte.' : 'Ese día aún no tenías hábitos activos.'));
  }
  if (noTocan.length) {
    lista.append(h('details', { class: 'plegado', id: 'no-tocan' },
      h('summary', {}, esHoy ? 'Hoy no tocan, pero puedes' : 'No tocaban, pero puedes marcarlos'),
      noTocan.map((x) => fila(x, fecha, esHoy, marcarYPintar))));
  }

  if (esHoy) {
    const fijos = tocan.filter((x) => !(D.esFlexible(x, hoy) && x.umbral > 2));
    const listos = fijos.length && fijos.every((x) => datos.indice.has(D.clave(x.id, hoy)));
    if (listos) lista.append(cierre(hoy));
  }
  lista.append(h('a', { class: 'boton', href: '#habito/nuevo' }, 'Nuevo hábito'));
  return { nodo };
}

function fila(x, fecha, esHoy, alMarcar) {
  const r = datos.indice.get(D.clave(x.id, fecha));
  const a = esHoy ? D.aviso(x, datos.indice, fecha) : null;
  const titulo = `h-${x.id}`;
  const nota = r && h('textarea', {
    id: `nota-${x.id}`, class: 'propio campo-nota', rows: 1, maxlength: 500,
    'aria-label': `Nota de ${x.nombre}`,
    placeholder: r.estado === 'no' ? '¿Por qué? Si quieres.' : 'Una nota, si quieres.',
    value: r.nota, oninput: (e) => anotar(r.clave, e.target.value.trim()),
  });
  return h('article', { class: `habito${r ? ' marcado' : ''}`, 'aria-labelledby': titulo },
    h('div', { class: 'titulo' },
      h('h2', { id: titulo }, x.nombre),
      h('a', { class: 'redondo', href: `#habito/${encodeURIComponent(x.id)}`, 'aria-label': `Editar ${x.nombre}` }, icono('editar'))),
    h('p', { class: 'propio plan' }, D.frasePlan(x)),
    a && h('p', { class: 'aviso' }, D.textoAviso(a), a.dias >= 10 && [' ', h('a', { href: `#habito/${encodeURIComponent(x.id)}` }, 'Quizá el plan necesita un cambio.')]),
    h('div', { class: 'opciones', role: 'group', 'aria-labelledby': titulo }, OPCIONES.map(([estado, texto, detalle]) =>
      h('button', {
        type: 'button', id: `${estado}-${x.id}`, class: `opcion ${estado}`,
        'aria-pressed': String(r?.estado === estado), onclick: () => alMarcar(x, estado),
      }, h('span', { class: 'opcion-nombre' }, marca(estado), texto), h('small', {}, detalle(x))))),
    nota);
}

/** Como mucho dos recados: el ajuste de la semana y una sola cosa pendiente. */
function recados(hoy, repintar) {
  const lista = [];
  const ajuste = D.ajusteVigente(datos.revisiones, hoy);
  if (ajuste) lista.push(h('p', { class: 'recado' }, 'Esta semana decidiste: ', h('q', { class: 'propio' }, ajuste.ajuste)));

  if (D.revisionPendiente(datos.revisiones, datos.registros, hoy)) {
    lista.push(h('p', { class: 'recado' }, 'La semana está lista para mirarla. Son tres preguntas. ', h('a', { href: '#revision' }, 'Hacer la revisión')));
  } else if (D.tocaRespaldo(datos.meta, datos.registros, hoy)) {
    const u = datos.meta.ultimoRespaldo;
    lista.push(h('p', { class: 'recado' },
      u ? `Tu última copia es del ${fechaCorta(u)}. ` : 'Tu árbol vive solo en este dispositivo y aún no tiene copia. ',
      h('button', { type: 'button', class: 'enlace', id: 'copia-ya', onclick: async () => { await exportar(); repintar(); } }, 'Guardar copia'), ' ',
      h('button', { type: 'button', class: 'enlace suave', onclick: async () => { await ajustar('posponerRespaldo', sumar(hoy, 2)); repintar(); } }, 'En dos días')));
  } else if (instalacion.disponible() && datos.registros.length && !datos.meta.sinInstalar) {
    lista.push(h('p', { class: 'recado' }, 'Raíz puede quedar en tu pantalla de inicio, como cualquier app. ',
      h('button', { type: 'button', class: 'enlace', onclick: async () => { await instalacion.pedir(); repintar(); } }, 'Instalar'), ' ',
      h('button', { type: 'button', class: 'enlace suave', onclick: async () => { await ajustar('sinInstalar', true); repintar(); } }, 'No, gracias')));
  }
  return lista;
}

/** Cierre del día: un punto final, y a veces una nota tuya de otra época. */
function cierre(hoy) {
  const r = D.recuerdo(datos.registros, hoy);
  const habito = r && datos.habitos.find((x) => x.id === r.habito);
  return h('section', { class: 'cierre' },
    h('p', {}, 'Listo por hoy.'),
    habito && h('figure', {}, h('blockquote', { class: 'propio' }, r.nota),
      h('figcaption', {}, `Lo escribiste en ${habito.nombre}, ${fechaLarga(r.fecha, { anio: r.fecha.slice(0, 4) !== hoy.slice(0, 4) })}.`)));
}

function bienvenida() {
  return h('section', { class: 'bienvenida' },
    h('h2', {}, 'Cada hábito será una rama. Cada día cumplido, una hoja.'),
    h('p', {}, 'Empieza con uno o dos. Las demás ramas pueden esperar.'),
    h('ul', { class: 'ideas' }, Object.entries(IDEAS).map(([k, i]) =>
      h('li', {}, h('a', { href: `#habito/nuevo?idea=${k}` }, h('strong', {}, i.nombre), h('span', { class: 'propio' }, D.frasePlan(i)))))),
    h('div', { class: 'acciones' },
      h('a', { class: 'boton principal', href: '#habito/nuevo' }, 'Escribir el mío'),
      h('a', { class: 'boton', href: '#arbol?ejemplo=1' }, 'Ver un árbol de un año')),
    h('p', { class: 'nota' }, '¿Ya tenías una copia? ', h('a', { href: '#ajustes' }, 'Impórtala en Ajustes'), '.'));
}
