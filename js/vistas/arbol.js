// El árbol en grande: recorrer el tiempo, mirar una rama, tocar una hoja.
import { arbolDeEjemplo } from '../ejemplo.js';
import { arribos as misArribos, datos, hoy as diaActual } from '../estado.js';
import { comoVa, contarHojas, crearEscena } from '../escena.js';
import { diferencia, fechaLarga, relativa, sumar } from '../fechas.js';
import { guardarFondo } from '../fondo.js';
import { AVES, marco } from '../aves.js';
import { llegadas } from '../visitantes.js';
import { agregar, h, icono, llenar, mayuscula, svg } from '../ui.js';
import { contarTocado } from './hoy.js';

export function vistaArbol({ parametros }) {
  const hoy = diaActual();
  const ejemplo = parametros.has('ejemplo');
  const base = ejemplo ? arbolDeEjemplo(hoy) : datos;
  const arribos = ejemplo ? llegadas(base) : misArribos();
  const fuente = { ...base, arribos }; // Se calcula una vez: la reproducción lo usa en cada cuadro.
  const primera = fuente.habitos.reduce((m, x) => (x.creado < m ? x.creado : m), hoy);
  const total = diferencia(primera, hoy);
  let resaltar = null;
  let cuadro = 0;

  const pie = h('p', { class: 'pie-escena', 'aria-live': 'polite' });
  const escena = crearEscena({
    alTocar: (cosa) => {
      detener();
      if (ejemplo) return;
      llenar(pie, contarTocado(cosa, hoy) ?? textoFecha());
    },
  });
  let fecha = hoy;
  let modelo = escena.mostrar(fuente, hoy);
  const textoFecha = () => `${mayuscula(relativa(fecha, hoy))}: ${contarHojas(modelo.hojas)}`;

  const barra = h('input', {
    type: 'range', id: 'tiempo', min: 0, max: Math.max(total, 1), value: Math.max(total, 1), 'aria-label': 'Recorrer el tiempo',
    oninput: () => { detener(); ver(Number(barra.value)); },
  });
  const boton = h('button', { type: 'button', class: 'redondo', id: 'crecer', onclick: () => (cuadro ? detener() : reproducir()) });

  function ver(dia) {
    fecha = sumar(primera, dia);
    modelo = escena.mostrar(fuente, fecha, { resaltar });
    barra.setAttribute('aria-valuetext', fechaLarga(fecha, { anio: true }));
    llenar(pie, textoFecha());
    pintarRamas();
  }
  /** La lista dice lo mismo que el dibujo: cómo iba cada rama en la fecha que se mira. */
  function pintarRamas() {
    const actual = new Map(modelo.ramas.map((r) => [r.id, r]));
    // Si la rama elegida aún no existía, se suelta: si no, quedaría apagado el árbol entero.
    if (resaltar && !actual.has(resaltar)) elegir(null);
    for (const [id, b] of botones) {
      const r = actual.get(id);
      b.querySelector('small').textContent = r ? comoVa(r) : 'aún no existía';
      b.disabled = !r;
    }
  }
  function elegir(id) {
    resaltar = id;
    for (const [otra, b] of botones) b.setAttribute('aria-pressed', String(otra === id));
    escena.opciones({ resaltar });
    verRama.remove();
    if (id && !ejemplo) { verRama.href = `#rama/${encodeURIComponent(id)}`; botones.get(id).after(verRama); }
  }
  function pintarBoton() {
    llenar(boton, icono(cuadro ? 'parar' : 'reproducir'));
    boton.setAttribute('aria-label', cuadro ? 'Detener' : 'Ver cómo creció');
  }
  function detener() {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    pintarBoton();
  }
  function reproducir() {
    const duracion = Math.min(9000, 2500 + total * 25);
    let inicio;
    let ultimo = -1;
    const paso = (t) => {
      inicio ??= t;
      const parte = Math.min(1, (t - inicio) / duracion);
      const dia = Math.round(parte * total);
      if (dia !== ultimo) { barra.value = dia; ver(dia); ultimo = dia; }
      if (parte < 1 && boton.isConnected) cuadro = requestAnimationFrame(paso);
      else detener();
    };
    cuadro = requestAnimationFrame(paso);
    pintarBoton();
  }
  pintarBoton();
  agregar(pie, textoFecha());

  const verRama = h('a', { class: 'ver-rama' }, 'Ver esta rama');
  const botones = new Map(fuente.habitos.filter((x) => modelo.ramas.some((r) => r.id === x.id)).map((x) => [x.id, h('button', {
    type: 'button', class: 'rama', 'aria-pressed': 'false', onclick: () => elegir(resaltar === x.id ? null : x.id),
  }, h('span', {}, x.nombre), h('small'))]));
  pintarRamas();
  const ramas = [...botones.values()];

  escena.nodo.classList.add('grande');
  escena.nodo.prepend(h('header', { class: 'cabecera' }, h('h1', {}, ejemplo ? 'Árbol de ejemplo' : 'Tu árbol')));
  agregar(escena.nodo, pie);
  const nodo = h('div', { class: 'pantalla con-escena' }, escena.nodo, h('div', { class: 'lista' },
    ejemplo && h('p', { class: 'recado' }, 'Este año es inventado y no se guarda. ', h('a', { href: datos.habitos.length ? '#arbol' : '#hoy' }, datos.habitos.length ? 'Ver el tuyo' : 'Empezar el mío')),
    total > 0 && h('div', { class: 'tiempo' }, boton, barra),
    ramas.length ? h('div', { class: 'ramas', role: 'group', 'aria-label': 'Ramas' }, ramas)
      : h('p', { class: 'vacio' }, 'Todavía es solo un tallo. La primera rama sale con tu primer hábito.'),
    arribos.size > 0 && !ejemplo && h('a', { class: 'al-cuaderno', href: '#cuaderno' },
      h('span', { class: 'fila-aves', 'aria-hidden': 'true' }, [...arribos.keys()].slice(-5).map((id) => svg(AVES[id](), { viewBox: marco(id) }))),
      h('span', {}, 'Cuaderno de campo'), icono('adelante')),
    base.registros.length > 0 && h('button', { type: 'button', class: 'boton con-icono', id: 'fondo', onclick: () => guardarFondo(fuente, hoy) }, icono('imagen'), 'Usar de fondo de pantalla'),
    h('details', { class: 'plegado' }, h('summary', {}, 'Cómo se lee'),
      h('ul', { class: 'leyenda-arbol' },
        h('li', {}, 'Hoja grande: un día completo. Hoja pequeña: un día mínimo.'),
        h('li', {}, 'Raíces: crecen cada día que registras algo, también un «No hoy».'),
        h('li', {}, 'Flor: una revisión semanal. Tócala para releerla.'),
        h('li', {}, 'Aves: cada una llegó por algo que hiciste, y cada día vienen unas distintas.'),
        h('li', {}, 'Luciérnagas: salen de noche. Cada una guarda una línea que escribiste.'),
        h('li', {}, 'Hojas secas: esa rama lleva días sin visita. Reverdece en cuanto vuelves.'),
        h('li', {}, 'Cada rama muestra sus 170 hojas más recientes. Las viejas ya son madera.'))),
    !ejemplo && h('a', { class: 'boton', href: '#arbol?ejemplo=1' }, 'Ver un árbol de un año')));
  return { nodo, alSalir: detener };
}
