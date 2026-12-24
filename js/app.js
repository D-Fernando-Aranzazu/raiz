// Arranque y navegación. Cada pantalla es una función que devuelve { nodo, alSalir? }.
import { alCambiarEnOtraPestana, cargar, hoy } from './estado.js';
import { instalacion } from './sistema.js';
import { avisar, h, icono } from './ui.js';
import { aplicarTema, vistaAjustes } from './vistas/ajustes.js';
import { vistaArbol } from './vistas/arbol.js';
import { vistaCuaderno } from './vistas/cuaderno.js';
import { vistaHabito } from './vistas/habito.js';
import { vistaHoy } from './vistas/hoy.js';
import { vistaMomento } from './vistas/momento.js';
import { vistaPatrones } from './vistas/patrones.js';
import { vistaRama } from './vistas/rama.js';
import { vistaRevision } from './vistas/revision.js';

const VISTAS = { hoy: vistaHoy, arbol: vistaArbol, patrones: vistaPatrones, revision: vistaRevision, habito: vistaHabito, ajustes: vistaAjustes, rama: vistaRama, momento: vistaMomento, cuaderno: vistaCuaderno };
/** Pantallas interiores: qué sección del menú queda encendida. */
const SECCION = { rama: 'hoy', momento: 'hoy', habito: 'hoy', cuaderno: 'arbol' };
const MENU = [['hoy', 'Hoy'], ['arbol', 'Árbol'], ['patrones', 'Patrones'], ['revision', 'Revisión']];
const vista = document.getElementById('vista');
let salir = null;
let diaPintado = null;

const ir = (destino) => {
  if (location.hash === destino) pintar();
  else location.hash = destino;
};

/** Dibuja la pantalla actual. Con `conservar`, mantiene el foco y la posición. */
function pintar({ conservar = false } = {}) {
  const [ruta, consulta = ''] = location.hash.slice(1).split('?');
  const [nombre, id = ''] = ruta.split('/');
  const cual = nombre in VISTAS ? nombre : 'hoy';
  const parametros = new URLSearchParams(consulta);
  const foco = conservar ? document.activeElement?.id : null;
  const altura = scrollY;
  const abiertos = conservar ? [...vista.querySelectorAll('details[open][id]')].map((d) => d.id) : [];

  salir?.();
  const r = VISTAS[cual]({ id: decodeURIComponent(id), parametros, ir, repintar: () => pintar({ conservar: true }) });
  salir = r.alSalir ?? null;
  vista.replaceChildren(r.nodo);
  diaPintado = hoy();
  for (const d of abiertos) document.getElementById(d)?.setAttribute('open', '');

  document.getElementById('menu').replaceChildren(...MENU.map(([ruta2, texto]) =>
    h('a', { href: `#${ruta2}`, 'aria-current': ruta2 === (SECCION[cual] ?? cual) ? 'page' : null }, icono(ruta2), texto)));
  document.title = cual === 'hoy' ? 'Raíz' : `${vista.querySelector('h1')?.textContent ?? ''} | Raíz`;
  if (conservar) {
    if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
    scrollTo(0, altura);
  } else {
    scrollTo(0, 0);
  }
}

function prepararSinInternet() {
  if (!('serviceWorker' in navigator)) return;
  const habia = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').then((registro) => {
    const ofrecer = (sw) => avisar('Hay una versión nueva de Raíz.', { texto: 'Actualizar', hacer: () => sw.postMessage('actualizar') }, 0);
    if (registro.waiting && habia) ofrecer(registro.waiting);
    registro.addEventListener('updatefound', () => {
      const sw = registro.installing;
      sw?.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) ofrecer(sw); });
    });
  }).catch((e) => console.warn('Sin modo offline:', e));
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habia || recargando) return; // La primera instalación no necesita recargar.
    recargando = true;
    location.reload();
  });
}

const escribiendo = () => ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName);

try {
  await cargar();
  aplicarTema();
  addEventListener('hashchange', () => pintar());
  // La app puede quedar abierta toda la noche: al volver, el día debe ser el correcto.
  // Las notas se guardan al escribir; solo se respeta un formulario a medias.
  const cambioDeDia = () => {
    const formulario = /^#momento/.test(location.hash) || (/^#(habito|revision)/.test(location.hash) && escribiendo());
    if (!document.hidden && hoy() !== diaPintado && !formulario) pintar({ conservar: true });
  };
  document.addEventListener('visibilitychange', cambioDeDia);
  setInterval(cambioDeDia, 30000);
  alCambiarEnOtraPestana(async () => {
    await cargar();
    aplicarTema();
    if (!escribiendo()) pintar({ conservar: true });
  });
  instalacion.escuchar(() => { if (!escribiendo()) pintar({ conservar: true }); });
  pintar();
} catch (e) {
  console.error(e);
  vista.replaceChildren(h('div', { class: 'pantalla texto' }, h('h1', {}, 'No se pudieron abrir tus datos'),
    h('p', {}, 'El navegador no deja usar su almacenamiento. Suele pasar en modo incógnito o sin espacio libre. Abre Raíz en una ventana normal y vuelve a intentar.')));
}
prepararSinInternet();
