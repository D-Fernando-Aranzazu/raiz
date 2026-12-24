// Cuaderno de campo: quién ha llegado al árbol, cuándo y por qué.
import { AVES } from '../aves.js';
import { ajustar, datos, hoy as diaActual, porConocer } from '../estado.js';
import { fechaLarga } from '../fechas.js';
import { VISITANTES, llegadas, visitasDe } from '../visitantes.js';
import { h, icono, svg } from '../ui.js';

const VISTA = '-22 -23 44 34';

export function vistaCuaderno({ parametros }) {
  const hoy = diaActual();
  const mapa = llegadas(datos);
  const presentes = visitasDe(mapa, hoy);
  const nuevos = porConocer();
  if (nuevos.length) ajustar('visitantesVistos', [...mapa.keys()], false);

  const llegados = VISITANTES.filter((v) => mapa.has(v.id)).sort((a, b) => mapa.get(b.id).localeCompare(mapa.get(a.id)));
  const faltan = VISITANTES.filter((v) => !mapa.has(v.id));
  const elegido = llegados.find((v) => v.id === parametros.get('ver'));
  const orden = elegido ? [elegido, ...llegados.filter((v) => v !== elegido)] : llegados;

  const ficha = (v) => h('article', { class: `ficha${nuevos.includes(v.id) ? ' nueva-ficha' : ''}`, id: `ave-${v.id}` },
    svg(AVES[v.id](), { viewBox: VISTA, role: 'img', 'aria-label': `Dibujo de ${v.nombre}` }),
    h('div', {},
      h('h2', {}, v.nombre), h('p', { class: 'cientifico' }, v.cientifico),
      h('p', {}, v.motivo), h('p', { class: 'nota' }, v.dato),
      h('p', { class: 'nota' }, `Desde el ${fechaLarga(mapa.get(v.id), { anio: mapa.get(v.id).slice(0, 4) !== hoy.slice(0, 4) })}.${presentes.includes(v.id) ? ' Hoy está en tu árbol.' : ''}`)));

  return {
    nodo: h('div', { class: 'pantalla texto' },
      h('header', { class: 'barra' }, h('a', { class: 'redondo', href: '#arbol', 'aria-label': 'Volver al árbol' }, icono('atras')), h('h1', {}, 'Cuaderno de campo')),
      h('p', { class: 'nota' }, llegados.length
        ? 'Los que llegan se quedan. Cada día se posan unos distintos.'
        : 'Las aves llegan solas, por cosas que haces. La primera viene con tu primera hoja.'),
      orden.map(ficha),
      faltan.length > 0 && h('section', {}, h('h2', {}, 'Todavía por ahí'),
        h('ul', { class: 'siluetas' }, faltan.map((v) => h('li', {}, svg(AVES[v.id](), { viewBox: VISTA, 'aria-hidden': 'true' }), h('span', {}, v.pista)))))),
  };
}
