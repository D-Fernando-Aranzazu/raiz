// Piezas pequeñas de interfaz. Todo texto entra como nodo de texto, nunca como HTML.

const sinVacios = (hijos) => hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false);
/** Como append y replaceChildren, pero sin pintar «false» ni «null» cuando un hijo es opcional. */
export const agregar = (caja, ...hijos) => caja.append(...sinVacios(hijos));
export const llenar = (caja, ...hijos) => caja.replaceChildren(...sinVacios(hijos));

export const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Un segundo toque mientras la acción corre no la repite. */
export function unaVez(accion) {
  let ocupada = false;
  return async (...datos) => {
    if (ocupada) return;
    ocupada = true;
    try { await accion(...datos); } finally { ocupada = false; }
  };
}

export function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  agregar(el, hijos);
  return el;
}

/** SVG propio de la app (sin texto de la persona). */
export function svg(contenido, props = {}) {
  const caja = document.createElement('template');
  caja.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${contenido}</svg>`;
  const el = caja.content.firstElementChild;
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  return el;
}

const TRAZOS = {
  hoy: '<path d="M12 20V11M12 13C12 8.5 8.6 6 4.5 6 4.500 10.500 7.500 13 12 13ZM12 10.500C12 7 14.700 4.500 19.500 4.500 19.500 8.500 16.500 10.500 12 10.500Z"/>',
  arbol: '<path d="M12 21v-8M12 17l-3.500-3M12 3a5 5 0 0 1 4.800 6.400A4 4 0 0 1 15.500 17h-7A4 4 0 0 1 7.200 9.400 5 5 0 0 1 12 3Z"/>',
  patrones: '<path d="M5 20v-6M10 20V8M15 20v-9M20 20V4"/>',
  revision: '<path d="M5 4h14v16H5zM8.500 9h7M8.500 13h7M8.500 17h4"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  adelante: '<path d="M9 5l7 7-7 7"/>',
  editar: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  reproducir: '<path d="M8 5l11 7-11 7z"/>',
  imagen: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="9" r="1.300"/>',
  parar: '<path d="M8 5v14M16 5v14"/>',
};
export const icono = (nombre) => svg(TRAZOS[nombre], { viewBox: '0 0 24 24', class: 'icono', 'aria-hidden': 'true' });

/** Hoja suelta, la misma del árbol: grande = completo, pequeña = mínimo. */
export function marca(estado) {
  const dibujos = {
    completo: '<path class="llena" d="M12 21C4 16 5 7 12 2.500 19 7 20 16 12 21Z"/>',
    minimo: '<path class="llena" d="M12 18.500C7 15.500 7.500 9.500 12 6.500 16.500 9.500 17 15.500 12 18.500Z"/>',
    no: '<path class="linea" d="M8 12h8"/>',
    nada: '<circle class="punto" cx="12" cy="12" r="1.8"/>',
  };
  return svg(dibujos[estado], { viewBox: '0 0 24 24', class: `marca ${estado}`, 'aria-hidden': 'true' });
}

let reloj;
let enPantalla = null;
function quitarMensaje() {
  clearTimeout(reloj);
  enPantalla = null;
  llenar(document.getElementById('mensajes'));
}
/** Al pasar a otra pantalla, el mensaje de la anterior no debe tapar nada. Se queda el que se
    acaba de dar para la nueva, y los que ofrecen algo que se perdería («Deshacer»). */
export function cambiarDePantalla() {
  if (!enPantalla || enPantalla.sigue) return;
  if (enPantalla.recien && performance.now() - enPantalla.cuando < 400) enPantalla.recien = false; // Acompaña un solo cambio.
  else quitarMensaje();
}
/** Mensaje breve al pie, con una acción opcional. Si la acción es `pasajera`, se va al cambiar de pantalla. */
export function avisar(texto, accion, ms = 5000) {
  const zona = document.getElementById('mensajes');
  clearTimeout(reloj);
  enPantalla = { recien: true, cuando: performance.now(), sigue: !ms || Boolean(accion && !accion.pasajera) };
  llenar(zona, h('div', { class: 'mensaje' }, h('span', {}, texto),
    accion && h('button', { type: 'button', class: 'enlace', onclick: () => { quitarMensaje(); accion.hacer(); } }, accion.texto)));
  if (ms) reloj = setTimeout(quitarMensaje, ms);
}

/** Pregunta con botones. Devuelve el valor elegido o null si se cierra. */
export function preguntar(titulo, cuerpo, opciones) {
  return new Promise((ok) => {
    const d = h('dialog', { class: 'dialogo', 'aria-labelledby': 'dialogo-titulo' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'dialogo-titulo' }, titulo), h('p', {}, cuerpo),
        h('div', { class: 'acciones' }, opciones.map((o) =>
          h('button', { value: o.valor, class: o.principal ? 'boton principal' : 'boton' }, o.texto)))));
    d.addEventListener('close', () => { d.remove(); ok(d.returnValue || null); });
    agregar(document.body, d);
    d.showModal();
  });
}
