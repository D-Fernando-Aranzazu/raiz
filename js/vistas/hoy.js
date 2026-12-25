// Hoy: el árbol arriba, siempre a la vista, y debajo los hábitos para marcar.
import { estado as estadoCarpeta } from '../carpeta.js';
import * as D from '../dominio.js';
import { ajustar, anotar, arribos, datos, escribirLinea, guardarHabito, hoy as diaActual, marcar, poner, porConocer, recien } from '../estado.js';
import { diaDe, esFecha, fechaCorta, fechaLarga, nombreDia, diaSemana, relativa, sumar } from '../fechas.js';
import { contarHojas, crearEscena } from '../escena.js';
import { IDEAS } from '../ideas.js';
import { loHecho, observacionDelDia, preguntaDelDia } from '../miradas.js';
import { tocarNota } from '../sonido.js';
import { visitante } from '../visitantes.js';
import { agregar, avisar, h, icono, llenar, marca, unaVez } from '../ui.js';
import { instalacion, exportar } from '../sistema.js';
import { cajaCarpeta } from './carpeta.js';

/** Lo marcado en esta visita sigue abierto; al volver a entrar, se pliega. */
const recientes = new Set();
/** El aviso de la carpeta sale arriba solo si ya hacía falta al entrar. Lo que falte después se dice
    al final: si apareciera arriba, movería los botones justo cuando se van a tocar. */
let copiaArriba = false;
let cola = Promise.resolve();
let ultimoToque = { boton: '', cuando: 0 };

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
    return [`${habito.nombre}, ${relativa(r.fecha, hoy)}: ${loHecho(habito, r)}.`, r.nota && h('q', { class: 'propio' }, r.nota)];
  }
  if (cosa?.flor) {
    const r = datos.revisiones.find((x) => x.semana === cosa.flor.semana);
    if (!r) return null;
    return [`Revisión de la semana del ${fechaCorta(r.semana)}.`,
      (r.funciono || r.ajuste) && h('q', { class: 'propio' }, r.funciono || r.ajuste)];
  }
  if (cosa?.luz) {
    const l = datos.lineas.find((x) => x.fecha === cosa.luz.fecha);
    return l ? [`Una línea ${relativa(l.fecha, hoy) === 'hoy' ? 'de hoy' : relativa(l.fecha, hoy) === 'ayer' ? 'de ayer' : `del ${fechaLarga(l.fecha)}`}.`, h('q', { class: 'propio' }, l.texto)] : null;
  }
  if (cosa?.visita) {
    const v = visitante(cosa.visita.id);
    return [`${v.nombre}. ${v.motivo} `, h('a', { href: `#cuaderno?ver=${v.id}` }, 'Ver en el cuaderno')];
  }
  return null;
}

/** Aviso de que un ave acaba de llegar. */
export const presentar = (id, ir) => avisar(`Llegó un visitante: ${visitante(id).nombre}.`, { texto: 'Conocerlo', pasajera: true, hacer: () => ir(`#cuaderno?ver=${id}`) }, 9000);

export function vistaHoy({ parametros, repintar, ir, conservar }) {
  if (!conservar) {
    recientes.clear();
    ultimoToque = { boton: '', cuando: 0 }; // Salir y volver no es un toque doble.
    // Al volver de un momento, lo recién marcado queda abierto: ahí se escribe la nota.
    if (recien.nueva) recientes.add(recien.nueva);
    copiaArriba = estadoCarpeta().atrasada;
  }
  const hoy = diaActual();
  const pedida = parametros.get('dia');
  const fecha = esFecha(pedida) && pedida < hoy ? pedida : hoy;
  const esHoy = fecha === hoy;

  const pie = h('p', { class: 'pie-escena', 'aria-live': 'polite' });
  const escena = crearEscena({
    alTocar: (cosa) => llenar(pie, contarTocado(cosa, hoy) ?? textoPie()),
  });
  // El árbol muestra siempre el presente, aunque se esté marcando un día pasado.
  const modelo = escena.mostrar({ ...datos, arribos: arribos() }, hoy, { nueva: recien.nueva, llegando: recien.llegando });
  Object.assign(recien, { nueva: null, llegando: null }); // La bienvenida se ve una sola vez.
  const textoPie = () => {
    if (!modelo.hojas) return datos.habitos.length ? 'La primera hoja sale con lo primero que cumplas.' : '';
    if (modelo.hojas === 1) return '1 hoja. Tócala: es un día tuyo.';
    if (modelo.hojas < 8) return `${contarHojas(modelo.hojas)}. Toca una: es un día tuyo.`;
    const deHoy = datos.registros.filter((r) => r.fecha === hoy && D.cumplido(r)).length;
    return `${contarHojas(modelo.hojas)}${deHoy ? `, ${deHoy} de hoy` : ''}`;
  };
  agregar(pie, textoPie());

  const irADia = (f) => ir(f === hoy ? '#hoy' : `#hoy?dia=${f}`);
  escena.nodo.prepend(h('header', { class: 'cabecera' },
    h('button', { type: 'button', class: 'redondo', id: 'dia-antes', 'aria-label': 'Día anterior', onclick: () => irADia(sumar(fecha, -1)) }, icono('atras')),
    h('h1', {}, esHoy ? fechaLarga(fecha) : relativa(fecha, hoy)),
    h('button', { type: 'button', class: 'redondo', id: 'dia-despues', 'aria-label': 'Día siguiente', disabled: esHoy, onclick: () => irADia(sumar(fecha, 1)) }, icono('adelante')),
    h('a', { class: 'redondo aparte', href: '#ajustes', 'aria-label': 'Ajustes' }, icono('ajustes'))));
  agregar(escena.nodo, pie);

  const lista = h('div', { class: 'lista' });
  const nodo = h('div', { class: 'pantalla con-escena' }, escena.nodo, lista);

  if (!datos.habitos.length) {
    agregar(lista, bienvenida());
    return { nodo };
  }
  const alVolver = () => {
    if (document.hidden || !recientes.size || document.activeElement?.tagName === 'TEXTAREA') return;
    recientes.clear();
    repintar();
  };
  document.addEventListener('visibilitychange', alVolver);
  const alSalir = () => document.removeEventListener('visibilitychange', alVolver);

  const visibles = datos.habitos.filter((x) => D.existe(x, fecha) || datos.indice.has(D.clave(x.id, fecha)));
  const tocan = visibles.filter((x) => D.aplica(x, fecha) || datos.indice.has(D.clave(x.id, fecha)));
  const noTocan = visibles.filter((x) => !tocan.includes(x));

  if (!esHoy) agregar(lista, h('p', { class: 'nota' }, `Estás marcando ${relativa(fecha, hoy) === 'ayer' ? 'ayer' : `el ${fechaLarga(fecha)}`}. `, h('a', { href: '#hoy' }, 'Volver a hoy')));
  else if (hoy !== diaDe(new Date())) {
    agregar(lista, h('p', { class: 'nota' }, `Ya pasó la medianoche, pero esto aún cuenta como ${nombreDia(diaSemana(hoy))}.`));
  }
  const avisos = new Map(esHoy ? tocan.map((x) => [x.id, D.aviso(x, datos.indice, hoy)]).filter(([, a]) => a) : []);
  // Al volver tras varios días, un solo recado en vez de un regaño por hábito.
  const regreso = avisos.size >= 2;
  if (esHoy) agregar(lista, recados(hoy, repintar, regreso && [...avisos.values()][0]));

  const marcarYPintar = (habito, estado, cuando) => {
    const clave = D.clave(habito.id, fecha);
    const boton = `${estado}|${clave}`;
    // Un toque doble no debe marcar y borrar enseguida.
    if (ultimoToque.boton === boton && cuando - ultimoToque.cuando < 450) return;
    ultimoToque = { boton, cuando };
    // Los toques se atienden en fila: marcar dos hábitos muy rápido no pierde ninguno.
    cola = cola.catch(() => {}).then(() => aplicar(habito, estado, clave));
  };
  const aplicar = async (habito, estado, clave) => {
    const nuevo = datos.indice.get(clave)?.estado === estado ? null : estado; // Tocar otra vez lo mismo lo borra.
    const { llego, previo } = await marcar(habito.id, fecha, nuevo);
    if (nuevo) recientes.add(clave); else recientes.delete(clave);
    if (!nuevo && previo) avisar(previo.nota ? 'Marca y nota borradas.' : 'Marca borrada.', { texto: 'Deshacer', hacer: async () => { await poner(clave, previo); recientes.add(clave); repintar(); } }, 9000);
    if (nuevo && nuevo !== 'no') {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      tocarNota(habito.ranura, nuevo);
    }
    if (llego) presentar(llego, ir);
    // Al marcar se van o vuelven la frase del plan y los avisos. La opción tocada no se mueve de su sitio:
    // si subiera, quedaría debajo del árbol.
    const arriba = () => document.getElementById(`${estado}-${habito.id}`)?.getBoundingClientRect().top;
    const antes = arriba();
    repintar();
    const despues = arriba();
    if (antes !== undefined && despues !== undefined) scrollBy(0, despues - antes);
  };

  const pintarFila = (x) => fila(x, fecha, esHoy, marcarYPintar, regreso ? null : avisos.get(x.id));
  agregar(lista, tocan.map(pintarFila));
  if (!tocan.length) {
    agregar(lista, h('p', { class: 'vacio' }, visibles.length ? 'Hoy no toca nada. Descansar también es parte.' : 'Ese día aún no tenías hábitos activos.'));
  }
  if (noTocan.length) {
    agregar(lista, h('details', { class: 'plegado', id: 'no-tocan' },
      h('summary', {}, esHoy ? 'Hoy no tocan, pero puedes' : 'No tocaban, pero puedes marcarlos'),
      noTocan.map(pintarFila)));
  }
  const fijos = tocan.filter((x) => !D.esOcasional(x, hoy));
  const pendientes = fijos.filter((x) => !datos.indice.has(D.clave(x.id, fecha)));
  if (esHoy && pendientes.length >= 2 && tocan.some((x) => datos.indice.has(D.clave(x.id, hoy)))) {
    agregar(lista, h('button', {
      type: 'button', class: 'enlace suave', id: 'lo-demas', onclick: async () => {
        for (const x of pendientes) await marcar(x.id, hoy, 'no');
        avisar('Anotado. Mañana sigue.', { texto: 'Deshacer', hacer: async () => { for (const x of pendientes) await poner(D.clave(x.id, hoy), null); repintar(); } }, 9000);
        repintar();
      },
    }, 'Lo demás, hoy no'));
  }

  agregar(lista, lineaDelDia(fecha, esHoy));
  if (!lista.querySelector('[data-carpeta]')) agregar(lista, cajaCarpeta('aviso'));
  if (esHoy) {
    if (fijos.length && !pendientes.length) agregar(lista, cierre(hoy));
  }
  agregar(lista, h('a', { class: 'boton', href: '#habito/nuevo' }, 'Nuevo hábito'));
  return { nodo, alSalir };
}

function fila(x, fecha, esHoy, alMarcar, a) {
  const r = datos.indice.get(D.clave(x.id, fecha));
  const titulo = `h-${x.id}`;
  const nota = r && h('textarea', {
    id: `nota-${x.id}`, class: 'propio campo-nota', rows: 1, maxlength: 500,
    'aria-label': `Nota de ${x.nombre}`,
    placeholder: r.estado === 'no' ? '¿Por qué? Si quieres.' : 'Una nota, si quieres.',
    value: r.nota, oninput: (e) => anotar(r.clave, e.target.value.trim()),
  });
  const rama = `#rama/${encodeURIComponent(x.id)}`;
  const opciones = h('div', { class: 'opciones', role: 'group', 'aria-labelledby': titulo }, OPCIONES.map(([estado, texto, detalle]) =>
    h('button', {
      type: 'button', id: `${estado}-${x.id}`, class: `opcion ${estado}`,
      'aria-pressed': String(r?.estado === estado), onclick: (e) => alMarcar(x, estado, e.timeStamp),
    }, h('span', { class: 'opcion-nombre' }, marca(estado), texto), h('small', {}, detalle(x)))));

  if (r && !recientes.has(r.clave)) {
    return h('details', { class: 'habito marcado plegada', id: `p-${x.id}` },
      h('summary', {}, marca(r.estado), h('span', { class: 'plegada-texto' }, h('h2', { id: titulo }, x.nombre),
        h('span', { class: 'hecho' }, r.estado === 'no' ? 'hoy no' : loHecho(x, r)), r.nota && h('q', { class: 'propio' }, r.nota))),
      opciones, nota, h('a', { class: 'ver-rama', href: rama }, 'Ver esta rama'));
  }
  // Lo que se hace cuando se presenta la ocasión no se cronometra.
  const empezable = esHoy && !r && !(D.esFlexible(x, fecha) && x.umbral >= 7);
  return h('article', { class: `habito${r ? ' marcado' : ''}`, 'aria-labelledby': titulo },
    h('div', { class: 'titulo' },
      h('h2', { id: titulo }, h('a', { href: rama }, x.nombre)),
      empezable && h('a', { class: 'empezar', href: `#momento/${encodeURIComponent(x.id)}`, 'aria-label': `Empezar un momento de ${x.nombre}` }, icono('reproducir'), 'Empezar')),
    !r && h('p', { class: 'propio plan' }, D.frasePlan(x)),
    a && h('p', { class: 'aviso' }, D.textoAviso(a), ' ', a.dias >= 10
      ? h('a', { href: `#habito/${encodeURIComponent(x.id)}` }, 'Quizá el plan necesita un cambio.')
      // Si ese día ya dijiste «No hoy», no se vuelve a preguntar.
      : !datos.indice.has(D.clave(x.id, a.falto)) && h('a', { href: `#hoy?dia=${a.falto}` },
        `¿Sí lo hiciste? Marcar ${relativa(a.falto, fecha) === 'ayer' ? 'ayer' : `el ${fechaLarga(a.falto)}`}`)),
    a && x.porque && h('p', { class: 'porque' }, 'Lo haces por esto: ', h('q', { class: 'propio' }, x.porque)),
    opciones, nota);
}

/** Al volver de una ausencia: nada que recuperar, solo por dónde empezar. */
function recadoRegreso(aviso, hoy, repintar) {
  const hay = (f) => datos.registros.some((r) => r.fecha === f);
  const fuera = !hay(sumar(hoy, -1)) && !hay(sumar(hoy, -2));
  return h('p', { class: 'recado' },
    fuera && !hay(hoy) ? 'Hace días que no pasas. ' : 'Hay ramas que llevan días solas. ',
    `Con una cosa pequeña basta hoy: ${aviso.habito.minima}. `,
    fuera && h('button', {
      type: 'button', class: 'enlace', id: 'estuve-fuera', onclick: unaVez(async () => {
        const nuevos = D.estuveFuera(datos.habitos, datos.indice, hoy);
        const previos = nuevos.map((n) => datos.habitos.find((x) => x.id === n.id));
        for (const x of nuevos) await guardarHabito(x);
        avisar('Esos días no cuentan. Tu árbol te esperó.', { texto: 'Deshacer', hacer: async () => { for (const x of previos) await guardarHabito(x); repintar(); } }, 9000);
        repintar();
      }),
    }, 'Estuve fuera esos días'));
}

/** Como mucho dos recados: el ajuste de la semana (o la bienvenida al volver) y una sola cosa pendiente. */
function recados(hoy, repintar, regreso) {
  const lista = [];
  if (regreso) lista.push(recadoRegreso(regreso, hoy, repintar));
  const ajuste = !regreso && D.ajusteVigente(datos.revisiones, hoy);
  if (ajuste) lista.push(h('p', { class: 'recado' }, 'Esta semana decidiste: ', h('q', { class: 'propio' }, ajuste.ajuste)));

  const nuevos = porConocer();
  const momento = datos.meta.momento;
  const enCurso = momento && datos.habitos.find((x) => x.id === momento.habito);
  if (enCurso) {
    lista.push(h('p', { class: 'recado' }, `Dejaste un momento de ${enCurso.nombre} abierto. `, h('a', { href: `#momento/${encodeURIComponent(enCurso.id)}` }, 'Volver a él')));
  } else if (regreso) {
    return lista; // Lo demás puede esperar.
  } else if (copiaArriba && estadoCarpeta().atrasada) {
    lista.push(cajaCarpeta('aviso'));
  } else if (D.revisionPendiente(datos.revisiones, datos.registros, hoy)) {
    lista.push(h('p', { class: 'recado' }, 'La semana está lista para mirarla. Son tres preguntas. ', h('a', { href: '#revision' }, 'Hacer la revisión')));
  } else if (!estadoCarpeta().activa && D.tocaRespaldo(datos.meta, datos.registros, hoy)) {
    const u = datos.meta.ultimoRespaldo;
    lista.push(h('p', { class: 'recado' },
      u ? `Tu última copia es del ${fechaCorta(u)}. ` : 'Tu árbol vive solo en este dispositivo y aún no tiene copia. ',
      h('button', { type: 'button', class: 'enlace', id: 'copia-ya', onclick: unaVez(async () => { await exportar(); repintar(); }) }, 'Guardar copia'), ' ',
      h('button', { type: 'button', class: 'enlace suave', onclick: async () => { await ajustar('posponerRespaldo', sumar(hoy, 2)); repintar(); } }, 'En dos días')));
  } else if (nuevos.length) {
    lista.push(h('p', { class: 'recado' }, nuevos.length === 1 ? `Hay un visitante en tu árbol: ${visitante(nuevos[0]).nombre}. ` : `Hay ${nuevos.length} visitantes nuevos en tu árbol. `,
      h('a', { href: `#cuaderno?ver=${nuevos[0]}` }, nuevos.length === 1 ? 'Conocerlo' : 'Conocerlos')));
  } else if (instalacion.disponible() && datos.registros.length && !datos.meta.sinInstalar) {
    lista.push(h('p', { class: 'recado' }, 'Raíz puede quedar en tu pantalla de inicio, como cualquier app. ',
      h('button', { type: 'button', class: 'enlace', onclick: async () => { await instalacion.pedir(); repintar(); } }, 'Instalar'), ' ',
      h('button', { type: 'button', class: 'enlace suave', onclick: async () => { await ajustar('sinInstalar', true); repintar(); } }, 'No, gracias')));
  }
  return lista;
}

/** Cierre del día: un punto final, y a veces una nota tuya de otra época. */
function cierre(hoy) {
  const r = D.recuerdo(datos.registros, hoy, datos.lineas);
  const habito = r && datos.habitos.find((x) => x.id === r.habito);
  const notado = observacionDelDia(datos, hoy);
  return h('section', { class: 'cierre' },
    h('h2', {}, 'Listo por hoy.'),
    notado && h('p', {}, notado),
    r && h('figure', {}, h('blockquote', { class: 'propio' }, r.nota),
      h('figcaption', {}, `Lo escribiste ${habito ? `en ${habito.nombre}, ` : ''}${habito ? '' : 'el '}${fechaLarga(r.fecha, { anio: r.fecha.slice(0, 4) !== hoy.slice(0, 4) })}.`)));
}

/** Un diario de una frase. La pregunta cambia cada día para dar por dónde empezar. */
function lineaDelDia(fecha, esHoy) {
  const actual = datos.lineas.find((l) => l.fecha === fecha);
  return h('section', { class: 'linea-dia' },
    h('label', { for: 'linea' }, esHoy ? 'Una línea de hoy' : 'Una línea de ese día'),
    h('textarea', {
      id: 'linea', class: 'propio campo-nota', rows: 1, maxlength: 500, value: actual?.texto ?? '',
      placeholder: preguntaDelDia(fecha), oninput: (e) => escribirLinea(fecha, e.target.value.trim()),
    }));
}

/** Ideas para empezar, sin las que ya se usan. */
export const listaIdeas = () => {
  const usados = datos.habitos.map((x) => x.nombre.toLowerCase());
  const libres = Object.entries(IDEAS).filter(([, i]) => !usados.includes(i.nombre.toLowerCase()));
  return libres.length ? h('ul', { class: 'ideas' }, libres.map(([k, i]) =>
    h('li', {}, h('a', { href: `#habito/nuevo?idea=${k}` }, h('strong', {}, i.nombre), h('span', { class: 'propio' }, D.frasePlan(i)))))) : null;
};

function bienvenida() {
  return h('section', { class: 'bienvenida' },
    h('h2', {}, 'Cada hábito será una rama. Cada día cumplido, una hoja.'),
    h('p', {}, 'Empieza con uno o dos. Las demás ramas pueden esperar.'),
    listaIdeas(),
    h('div', { class: 'acciones' },
      h('a', { class: 'boton principal', href: '#habito/nuevo' }, 'Escribir el mío'),
      h('a', { class: 'boton', href: '#arbol?ejemplo=1' }, 'Ver un árbol de un año')),
    h('p', { class: 'nota' }, '¿Ya tenías una copia? ', h('a', { href: '#ajustes' }, 'Impórtala en Ajustes'), '.'));
}
