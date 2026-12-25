// Un momento: tiempo tranquilo para empezar ahora mismo. Una hoja se abre
// mientras pasa el rato. Parar antes también vale.
import { clave } from '../dominio.js';
import { ajustar, corte, datos, hoy as diaActual, marcar } from '../estado.js';
import { diaDe, relativa } from '../fechas.js';
import { leerCantidad } from '../miradas.js';
import { tocarFinal } from '../sonido.js';
import { avisar, h, icono, llenar, mayuscula, svg } from '../ui.js';
import { presentar } from './hoy.js';

const HOJA = `<g class="abre"><path class="mitad" d="M0 0C-34-18-40-66 0-112Z"/><path class="mitad otra" d="M0 0C34-18 40-66 0-112Z"/>
  <path class="nervio" d="M0 0V-104M0-26L-15-39M0-26L15-39M0-50L-17-64M0-50L17-64M0-74L-12-85M0-74L12-85"/></g><path class="tallo" d="M-1.700-1C1 12 0 25-8 37H-2.500C5 25 4.500 11 1.700-1Z"/>
  <path class="mitad-fija" d="M2.400 13C6 4 14 2 23 1C21 10 13 17 2 16Z"/><path class="mitad-fija otra" d="M1 22C-4 15-11 13-19 14C-16 22-8 27 0 25Z"/>`;

export function vistaMomento({ id, ir, repintar, origen }) {
  const x = datos.habitos.find((y) => y.id === id);
  if (!x) return { nodo: h('div', { class: 'pantalla texto' }, h('h1', {}, 'Ese hábito ya no existe'), h('a', { class: 'boton', href: '#hoy' }, 'Ir a Hoy')) };

  const activo = datos.meta.momento?.habito === x.id ? datos.meta.momento : null;
  const cantidades = [x.minima, x.completa].map(leerCantidad).filter((q) => q?.unidad === 'minuto' && q.n <= 90).map((q) => q.n);
  // Las cantidades del plan siempre están; las demás completan hasta cinco.
  const opciones = [...new Set([...cantidades, 5, 2, 10, 25])].slice(0, 5).sort((a, b) => a - b);
  const minimo = leerCantidad(x.minima);
  let minutos = minimo?.unidad === 'minuto' && minimo.n <= 90 ? minimo.n : 5;
  let reloj = 0;
  let pantalla = null;

  const accion = `${mayuscula(x.entonces || x.minima || x.nombre)}.`; // Una copia vieja puede venir sin plan.
  const hoja = svg(HOJA, { viewBox: '-60 -120 120 160', class: 'hoja-momento', 'aria-hidden': 'true' });
  const abrir = (p) => hoja.style.setProperty('--p', p.toFixed(4));
  const zona = h('div', { class: 'zona-momento' });
  const nodo = h('div', { class: 'pantalla momento' },
    h('header', { class: 'barra' }, h('a', { class: 'redondo volver', href: origen, 'aria-label': 'Volver' }, icono('atras')), h('h1', {}, x.nombre)),
    hoja, zona);

  async function mantenerEncendida() {
    try {
      const permiso = await navigator.wakeLock?.request('screen');
      // Pudo terminar o cerrarse mientras el teléfono respondía.
      if (reloj) pantalla = permiso; else permiso?.release();
    } catch { /* Con poca batería el teléfono no lo permite. */ }
  }
  function preparar() {
    abrir(0);
    llenar(zona,
      h('p', { class: 'propio accion' }, accion),
      h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Minutos' }, opciones.map((m) => h('button', {
        type: 'button', 'aria-pressed': String(m === minutos), 'aria-label': `${m} minutos`,
        onclick: (e) => { minutos = m; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); },
      }, `${m} min`))),
      h('button', { type: 'button', class: 'boton principal', id: 'empezar', onclick: async () => { await ajustar('momento', { habito: x.id, inicio: Date.now(), minutos }, false); repintar(); } }, 'Empezar'),
      h('p', { class: 'nota' }, 'Solo empezar. Puedes parar cuando quieras.'));
  }
  function correr() {
    const falta = h('p', { class: 'falta', role: 'timer' });
    llenar(zona, h('p', { class: 'propio accion' }, accion), falta,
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
    if (p1() >= 1) return;
    reloj = setInterval(latido, 1000);
    mantenerEncendida();
  }
  const p1 = () => (Date.now() - activo.inicio) / (activo.minutos * 60000);

  function soltar() {
    clearInterval(reloj);
    reloj = 0;
    pantalla?.release();
    pantalla = null;
  }
  function terminar(completo) {
    soltar();
    const reciente = completo && p1() < 1.05;
    if (reciente) { tocarFinal(); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([20, 90, 20]); }
    // Cuenta para el día en que empezó, aunque se cierre después de medianoche o al otro día.
    const dia = diaDe(new Date(activo.inicio), corte());
    const contar = async (estado) => {
      await ajustar('momento', null, false);
      if (estado) {
        if (estado === 'minimo' && datos.indice.get(clave(x.id, dia))?.estado === 'completo') avisar('Ese día ya estaba completo. Así se queda.');
        else {
          const { llego } = await marcar(x.id, dia, estado);
          if (llego) presentar(llego, ir);
        }
      }
      ir(dia === diaActual() ? '#hoy' : `#hoy?dia=${dia}`);
    };
    llenar(zona,
      h('h2', { tabindex: -1 }, completo ? 'Ya está. ¿Hasta dónde llegaste?' : '¿Hasta dónde llegaste?'),
      dia !== diaActual() && h('p', { class: 'nota' }, `Lo empezaste ${relativa(dia, diaActual())}: cuenta para ese día.`),
      h('div', { class: 'llegaste' },
        h('button', { type: 'button', class: 'boton principal', id: 'fue-completo', onclick: () => contar('completo') }, `Completo: ${x.completa}`),
        h('button', { type: 'button', class: 'boton medio', id: 'fue-minimo', onclick: () => contar('minimo') }, `Mínimo: ${x.minima}`),
        h('button', { type: 'button', class: 'enlace suave', onclick: () => contar(null) }, 'Cerrar sin marcar'),
        !completo && p1() < 1 && h('button', { type: 'button', class: 'enlace suave', id: 'seguir', onclick: correr }, 'Seguir otro rato')));
    zona.querySelector('h2').focus({ preventScroll: true });
  }

  const alVolver = () => { if (!document.hidden && reloj) mantenerEncendida(); };
  document.addEventListener('visibilitychange', alVolver);
  if (activo) correr(); else preparar();
  return { nodo, alSalir: () => { soltar(); document.removeEventListener('visibilitychange', alVolver); } };
}
