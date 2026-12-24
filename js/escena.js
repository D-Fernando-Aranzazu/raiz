// La escena: árbol, suelo y, de noche, la luna con su fase real.
import { LIENZO, dibujarArbol, masCercana, modelarArbol } from './arbol.js';
import { estadoRama } from './dominio.js';
import { h, svg } from './ui.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const contarHojas = (n) => plural(n, 'hoja', 'hojas');

/** Fase entre 0 y 1 (0 = nueva, 0,5 = llena), contada desde la luna nueva del 6 de enero de 2000. */
export function faseLunar(fecha) {
  const ciclo = 29.530588853;
  const dias = (fecha.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  return (((dias / ciclo) % 1) + 1) % 1;
}

function luna(ahora) {
  const hora = ahora.getHours();
  if (hora >= 6 && hora < 18) return null;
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
  const ramas = modelo.ramas.map((r) => `${nombres.get(r.id)}: ${contarHojas(r.total)}, ${estadoRama(r.seco)}`);
  return `Árbol con ${contarHojas(modelo.hojas)}. ${ramas.join('. ')}`;
}

/** Crea la escena. `alTocar` recibe { hoja } o { flor }, o null si se tocó el vacío. */
export function crearEscena({ alTocar } = {}) {
  let modelo;
  let datos;
  let fecha;
  let opciones = {};
  const lienzo = svg('', { class: 'arbol', role: 'img', preserveAspectRatio: 'xMidYMax meet' });
  const nodo = h('div', { class: 'escena' }, luna(new Date()), lienzo);

  function pintar() {
    const { suelo } = LIENZO;
    lienzo.setAttribute('viewBox', modelo.vista.join(' '));
    lienzo.setAttribute('aria-label', describir(modelo, datos.habitos));
    lienzo.innerHTML = `<rect class="tierra" x="-3000" y="${suelo}" width="6400" height="600"/>${dibujarArbol(modelo, opciones)}`;
  }

  if (alTocar) {
    lienzo.addEventListener('click', (e) => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(lienzo.getScreenCTM().inverse());
      const escala = lienzo.getScreenCTM().a;
      const cosa = masCercana(modelo, p.x, p.y, 26 / escala); // 26 px: cómodo para el dedo.
      opciones = { ...opciones, nueva: null, elegida: cosa?.hoja?.clave ?? null };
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
