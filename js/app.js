// Arranque y navegación. Cada pantalla es una función que devuelve { nodo, alSalir? }.
import { iniciar as iniciarCarpeta } from './carpeta.js';
import { alCambiarEnOtraPestana, cargar, datos, hoy } from './estado.js';
import { cuidarDatos, instalacion } from './sistema.js';
import { avisar, cambiarDePantalla, h, icono, llenar } from './ui.js';
import { aplicarTema, vistaAjustes } from './vistas/ajustes.js';
import { vistaArbol } from './vistas/arbol.js';
import { refrescarCarpeta } from './vistas/carpeta.js';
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
let ultima = null; // Última pantalla dibujada.
let origen = '#hoy'; // Última sección del menú: a ella vuelven las pantallas interiores.

// Cada paso del historial recuerda su altura, para volver al mismo punto.
history.scrollRestoration = 'manual';
let puesto = history.state?.n ?? 0;
const pasos = [];

const ir = (destino) => {
  if (location.hash === destino) pintar();
  else location.hash = destino;
};

/** Un enlace mal escrito lleva a «ya no existe», no a una pantalla congelada. */
const legible = (id) => { try { return decodeURIComponent(id); } catch { return id; } };

/** Dibuja la pantalla actual. Con `conservar`, mantiene el foco y la posición. */
function pintar({ conservar = false } = {}) {
  const { hash } = location;
  const [ruta, consulta = ''] = hash.slice(1).split('?');
  const [nombre, id = ''] = ruta.split('/');
  const cual = nombre in VISTAS ? nombre : 'hoy';
  const parametros = new URLSearchParams(consulta);
  const foco = conservar || cual === ultima ? document.activeElement?.id : null;
  const altura = scrollY;
  const abiertos = conservar ? [...vista.querySelectorAll('details[open][id]')].map((d) => d.id) : [];

  if (!conservar) {
    vista.classList.remove('arbol-suelto');
    if (pasos[puesto]) pasos[puesto].altura = altura;
    const conocido = history.state?.n;
    if (conocido === undefined) {
      puesto = ultima === null ? 0 : puesto + 1;
      pasos.length = puesto;
      history.replaceState({ n: puesto }, '');
    } else puesto = conocido;
    pasos[puesto] = { hash, altura: pasos[puesto]?.altura ?? 0 };
    if (MENU.some(([m]) => m === cual)) origen = hash || '#hoy';
  }

  salir?.();
  const r = VISTAS[cual]({
    id: legible(id), parametros, ir, origen, conservar,
    // Un «Deshacer» puede llegar cuando ya se está en otra pantalla: no debe vaciar un formulario.
    repintar: () => { if (location.hash === hash || !/^#(habito|momento)/.test(location.hash)) pintar({ conservar: true }); },
  });
  salir = r.alSalir ?? null;
  llenar(vista, r.nodo);
  if (!conservar) cambiarDePantalla();
  diaPintado = hoy();
  for (const d of abiertos) document.getElementById(d)?.setAttribute('open', '');

  const seccion = SECCION[cual] === 'hoy' ? origen.slice(1).split('?')[0] : SECCION[cual] ?? cual;
  llenar(document.getElementById('menu'), MENU.map(([ruta2, texto]) =>
    h('a', { href: `#${ruta2}`, 'aria-current': ruta2 === seccion ? 'page' : null }, icono(ruta2), texto)));
  const titulo = vista.querySelector('h1');
  document.title = cual === 'hoy' ? 'Raíz' : `${titulo?.textContent ?? ''} | Raíz`;
  const mismo = foco && document.getElementById(foco);
  if (mismo) mismo.focus({ preventScroll: true });
  else if (!conservar && ultima !== null && titulo) {
    titulo.tabIndex = -1; // Quien usa lector de pantalla o teclado empieza por el título.
    titulo.focus({ preventScroll: true });
  }
  scrollTo(0, conservar ? altura : pasos[puesto].altura);
  ultima = cual;
}

// Las flechas de volver retroceden de verdad cuando se puede: así se conserva la posición.
vista.addEventListener('click', (e) => {
  const a = e.target.closest('a.volver');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if ((pasos[puesto - 1]?.hash || '#hoy') !== a.getAttribute('href') || puesto === 0) return;
  e.preventDefault();
  history.back();
});

// Al escribir, el árbol deja de estar fijo. Si volviera al soltar el campo, caería sobre lo que se va a
// tocar y el toque se perdería: espera a que la página esté arriba, donde fijarlo no tapa nada.
function fijarArbol() {
  if (!vista.classList.contains('arbol-suelto') || document.activeElement?.tagName === 'TEXTAREA') return;
  vista.classList.remove('arbol-suelto');
  const escena = vista.querySelector('.con-escena .escena');
  if (escena && scrollY > -parseFloat(getComputedStyle(escena).top)) vista.classList.add('arbol-suelto');
}
vista.addEventListener('focusin', (e) => {
  if (e.target.tagName === 'TEXTAREA' && e.target.closest('.con-escena')) vista.classList.add('arbol-suelto');
});
vista.addEventListener('focusout', () => setTimeout(fijarArbol));
addEventListener('scroll', fijarArbol, { passive: true });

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

// Si algo no se guarda, se dice. Perderlo en silencio sería peor.
addEventListener('unhandledrejection', (e) => {
  if (e.reason?.name === 'SinGuardar') avisar('No se pudo guardar lo último. Copia tu texto y vuelve a abrir Raíz.', null, 0);
});

try {
  await cargar();
  aplicarTema();
  addEventListener('hashchange', () => pintar());
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', aplicarTema);
  // Un formulario a medias o un momento en curso nunca se redibujan solos.
  const intocable = () => /^#(habito|momento)/.test(location.hash);
  // La app puede quedar abierta toda la noche: al volver, el día debe ser el correcto.
  // Si el día cambia mientras se escribe, se espera a que termine la frase.
  const cambioDeDia = (alVolver) => {
    if (document.hidden || hoy() === diaPintado || intocable() || (escribiendo() && !alVolver)) return;
    pintar({ conservar: true });
  };
  document.addEventListener('visibilitychange', () => cambioDeDia(true));
  setInterval(cambioDeDia, 30000, false);
  alCambiarEnOtraPestana(async () => {
    await cargar();
    aplicarTema();
    if (!escribiendo() && !intocable()) pintar({ conservar: true });
  });
  instalacion.escuchar(() => { if (!escribiendo() && !intocable()) pintar({ conservar: true }); });
  if (datos.habitos.length && instalacion.instalada()) cuidarDatos();
  // Se mira la carpeta antes de pintar, para que su aviso no mueva la pantalla después. Si tarda, no se espera.
  await Promise.race([iniciarCarpeta(refrescarCarpeta), new Promise((ok) => setTimeout(ok, 300))]);
  pintar();
} catch (e) {
  console.error(e);
  llenar(vista, h('div', { class: 'pantalla texto' }, h('h1', {}, 'No se pudieron abrir tus datos'),
    h('p', {}, 'El navegador no deja usar su almacenamiento. Suele pasar en modo incógnito o sin espacio libre. Abre Raíz en una ventana normal y vuelve a intentar.')));
}
prepararSinInternet();
