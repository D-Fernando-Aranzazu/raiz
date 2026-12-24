// Un momento: tiempo tranquilo para empezar ahora mismo. Una hoja se abre
// mientras pasa el rato. Parar antes también vale.
import { ajustar, datos, hoy as diaActual, marcar } from '../estado.js';
import { leerCantidad } from '../miradas.js';
import { tocarFinal } from '../sonido.js';
import { h, icono, svg } from '../ui.js';
import { presentar } from './hoy.js';

const HOJA = `<g class="abre"><path class="mitad" d="M0 0C-34-18-40-66 0-112Z"/><path class="mitad otra" d="M0 0C34-18 40-66 0-112Z"/>
  <path class="nervio" d="M0 0V-104M0-26L-15-39M0-26L15-39M0-50L-17-64M0-50L17-64M0-74L-12-85M0-74L12-85"/></g><path class="tallo" d="M0 0C2 14 0 24-6 34"/>`;

export function vistaMomento({ id, ir, repintar }) {
  const x = datos.habitos.find((y) => y.id === id);
  if (!x) return { nodo: h('div', { class: 'pantalla texto' }, h('h1', {}, 'Ese hábito ya no existe'), h('a', { class: 'boton', href: '#hoy' }, 'Ir a Hoy')) };

  const activo = datos.meta.momento?.habito === x.id ? datos.meta.momento : null;
  const cantidades = [x.minima, x.completa].map(leerCantidad).filter((q) => q?.unidad === 'minuto' && q.n <= 90).map((q) => q.n);
  const opciones = [...new Set([...cantidades, 2, 5, 10, 25])].sort((a, b) => a - b).slice(0, 5);
  let minutos = cantidades[0] ?? 5;
  let reloj = 0;
  let pantalla = null;

  const hoja = svg(HOJA, { viewBox: '-60 -120 120 160', class: 'hoja-momento', 'aria-hidden': 'true' });
  const abrir = (p) => hoja.style.setProperty('--p', p.toFixed(4));
  const zona = h('div', { class: 'zona-momento' });
  const nodo = h('div', { class: 'pantalla momento' },
    h('header', { class: 'barra' }, h('a', { class: 'redondo', href: '#hoy', 'aria-label': 'Volver a Hoy' }, icono('atras')), h('h1', {}, x.nombre)),
    hoja, zona);

  async function mantenerEncendida() {
    try { pantalla = await navigator.wakeLock?.request('screen'); } catch { /* Con poca batería el teléfono no lo permite. */ }
  }
  function preparar() {
    abrir(0);
    zona.replaceChildren(
      h('p', { class: 'propio accion' }, `${x.entonces[0].toUpperCase()}${x.entonces.slice(1)}.`),
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Minutos' }, opciones.map((m) => h('button', {
        type: 'button', 'aria-pressed': String(m === minutos), 'aria-label': `${m} minutos`,
        onclick: (e) => { minutos = m; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); },
      }, `${m} min`))),
      h('button', { type: 'button', class: 'boton principal', id: 'empezar', onclick: async () => { await ajustar('momento', { habito: x.id, inicio: Date.now(), minutos }, false); repintar(); } }, 'Empezar'),
      h('p', { class: 'nota' }, 'Solo empezar. Puedes parar cuando quieras.'));
  }
  function correr() {
    const falta = h('p', { class: 'falta', role: 'timer' });
    zona.replaceChildren(h('p', { class: 'propio accion' }, `${x.entonces[0].toUpperCase()}${x.entonces.slice(1)}.`), falta,
      h('button', { type: 'button', class: 'boton', id: 'parar', onclick: () => terminar(false) }, 'Terminar'));
    const latido = () => {
      // Se mide contra la hora de inicio: sigue bien aunque la pantalla se apague.
      const p = (Date.now() - activo.inicio) / (activo.minutos * 60000);
      abrir(Math.min(1, Math.max(0, p)));
      if (p >= 1) return terminar(true);
      const quedan = Math.ceil(activo.minutos * (1 - p));
      const t = quedan <= 1 ? 'Queda menos de un minuto' : `Quedan ${quedan} minutos`;
      if (falta.textContent !== t) falta.textContent = t;
    };
    latido();
    if (p1() < 1) reloj = setInterval(latido, 1000);
    mantenerEncendida();
  }
  const p1 = () => (Date.now() - activo.inicio) / (activo.minutos * 60000);

  function terminar(completo) {
    clearInterval(reloj);
    pantalla?.release();
    const reciente = completo && p1() < 1.05;
    if (reciente) { tocarFinal(); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([20, 90, 20]); }
    const contar = async (estado) => {
      await ajustar('momento', null, false);
      if (estado) {
        const llego = await marcar(x.id, diaActual(), estado);
        if (llego) presentar(llego, ir);
      }
      ir('#hoy');
    };
    zona.replaceChildren(
      h('h2', {}, completo ? 'Ya está. ¿Hasta dónde llegaste?' : '¿Hasta dónde llegaste?'),
      h('div', { class: 'llegaste' },
        h('button', { type: 'button', class: 'boton principal', id: 'fue-completo', onclick: () => contar('completo') }, `Completo: ${x.completa}`),
        h('button', { type: 'button', class: 'boton medio', id: 'fue-minimo', onclick: () => contar('minimo') }, `Mínimo: ${x.minima}`),
        h('button', { type: 'button', class: 'enlace suave', onclick: () => contar(null) }, 'Cerrar sin marcar')));
  }

  const alVolver = () => { if (!document.hidden && reloj) mantenerEncendida(); };
  document.addEventListener('visibilitychange', alVolver);
  if (activo) correr(); else preparar();
  return { nodo, alSalir: () => { clearInterval(reloj); pantalla?.release(); document.removeEventListener('visibilitychange', alVolver); } };
}
