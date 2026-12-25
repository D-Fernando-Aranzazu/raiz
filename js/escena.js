// La escena: el árbol bajo un cielo que sigue tu hora, con la luna en su fase real.
import { LIENZO, dibujarArbol, masCercana, modelarArbol } from './arbol.js';
import { estadoRama } from './dominio.js';
import { visitante } from './visitantes.js';
import { h, svg } from './ui.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const contarHojas = (n) => plural(n, 'hoja', 'hojas');
/** «12 hojas, verde». Sin hojas no hay nada seco que decir. */
export const comoVa = ({ total, seco, pausada }) => {
  const hojas = total ? contarHojas(total) : 'aún sin hojas';
  return pausada ? `${hojas}, en pausa` : total ? `${hojas}, ${estadoRama(seco)}` : hojas;
};

/** Fase entre 0 y 1 (0 = nueva, 0,5 = llena), contada desde la luna nueva del 6 de enero de 2000. */
export function faseLunar(fecha) {
  const ciclo = 29.530588853;
  const dias = (fecha.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  return (((dias / ciclo) % 1) + 1) % 1;
}

/** Momento del cielo. Las horas son las del trópico, casi iguales todo el año. */
export function cieloDe(ahora) {
  const hora = ahora.getHours() + ahora.getMinutes() / 60;
  if (hora >= 5 && hora < 7) return 'amanecer';
  if (hora >= 7 && hora < 17) return 'dia';
  if (hora >= 17 && hora < 18.5) return 'atardecer';
  return 'noche';
}

/** Sol o luna, en el punto del arco que corresponde a la hora. */
function astro(ahora) {
  const hora = ahora.getHours() + ahora.getMinutes() / 60;
  const deDia = hora >= 5.5 && hora < 18.25;
  const t = deDia ? (hora - 5.5) / 12.75 : ((hora + 24 - 18.25) % 24) / 11.25;
  const nodo = deDia ? svg('<circle r="9"/>', { viewBox: '-10 -10 20 20', class: 'sol', 'aria-hidden': 'true' }) : luna(ahora);
  nodo.style.left = `${Math.round(5 + t * 82)}%`;
  nodo.style.top = `${Math.round(58 + 90 * (2 * t - 1) ** 2)}px`;
  return nodo;
}

const ESTRELLAS = Array.from({ length: 34 }, (_, i) => {
  const a = (i * 0.61803) % 1;
  const b = (i * 0.38197 * 7.3) % 1;
  return `<circle cx="${(a * 400).toFixed(0)}" cy="${(b * 190).toFixed(0)}" r="${(0.5 + ((i * 37) % 10) / 13).toFixed(2)}" opacity="${(0.25 + ((i * 53) % 10) / 18).toFixed(2)}"/>`;
}).join('');

function luna(ahora) {
  const f = faseLunar(ahora);
  const r = 9;
  const creciente = f < 0.5;
  const rx = Math.abs(Math.cos(2 * Math.PI * f)) * r;
  const panza = (f < 0.25 || f > 0.75) === creciente ? 0 : 1;
  const d = `M0 ${-r}A${r} ${r} 0 0 ${creciente ? 1 : 0} 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${panza} 0 ${-r}Z`;
  return svg(`<circle class="sombra" r="${r}"/><path class="luz" d="${d}"/>`, { viewBox: '-10 -10 20 20', class: 'luna', 'aria-hidden': 'true' });
}

function describir(modelo, habitos) {
  const nombres = new Map(habitos.map((x) => [x.id, x.nombre]));
  const ramas = modelo.ramas.map((r) => `${nombres.get(r.id)}: ${comoVa(r)}`);
  const aves = modelo.visitas.map((v) => visitante(v.id).nombre);
  return `Árbol con ${contarHojas(modelo.hojas)}. ${ramas.join('. ')}${aves.length ? `. Hoy están: ${aves.join(', ')}` : ''}`;
}

/** Crea la escena. `alTocar` recibe { hoja } o { flor }, o null si se tocó el vacío. */
export function crearEscena({ alTocar } = {}) {
  let modelo;
  let datos;
  let fecha;
  let opciones = {};
  const lienzo = svg('', { class: 'arbol', role: 'img', preserveAspectRatio: 'xMidYMax meet' });
  const cielo = cieloDe(new Date());
  const noche = cielo === 'noche';
  const nodo = h('div', { class: 'escena', 'data-cielo': cielo },
    noche && svg(ESTRELLAS, { viewBox: '0 0 400 200', preserveAspectRatio: 'xMidYMin slice', class: 'estrellas', 'aria-hidden': 'true' }),
    astro(new Date()), lienzo);

  function pintar() {
    const { suelo } = LIENZO;
    lienzo.setAttribute('viewBox', modelo.vista.join(' '));
    lienzo.setAttribute('aria-label', describir(modelo, datos.habitos));
    lienzo.innerHTML = `<rect class="tierra" x="-3000" y="${suelo}" width="6400" height="600"/>${dibujarArbol(modelo, { ...opciones, noche })}`;
  }

  if (alTocar) {
    lienzo.addEventListener('click', (e) => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(lienzo.getScreenCTM().inverse());
      const escala = lienzo.getScreenCTM().a;
      const cosa = masCercana(modelo, p.x, p.y, 26 / escala, noche); // 26 px: cómodo para el dedo.
      opciones = { ...opciones, nueva: null, llegando: null, elegida: cosa?.hoja?.clave ?? null };
      pintar();
      alTocar(cosa);
    });
  }

  return {
    nodo,
    /** Dibuja los datos como estaban en `hasta`. */
    mostrar(nuevos, hasta, op = {}) {
      [datos, fecha, opciones] = [nuevos, hasta, op];
      modelo = modelarArbol(datos, fecha);
      pintar();
      return modelo;
    },
    opciones(op) {
      opciones = { ...opciones, ...op };
      pintar();
    },
  };
}
