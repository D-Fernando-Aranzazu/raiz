// Convierte el árbol de hoy en una imagen del tamaño de la pantalla.
import { LIENZO, dibujarArbol, modelarArbol } from './arbol.js';
import { cieloDe } from './escena.js';
import { avisar } from './ui.js';

const VARIABLES = ['--tierra', '--hoja-0', '--hoja-1', '--hoja-2', '--hoja-3', '--tallo', '--umbra', '--hoja-seca', '--madera', '--raices', '--petalo', '--centro', '--luz'];

/** SVG completo e independiente: lleva sus colores dentro. */
export function componerFondo(datos, hoy, ancho, alto, color, cielo) {
  const m = modelarArbol(datos, hoy);
  const [, , w, h] = m.vista;
  const razon = alto / ancho;
  // El árbol ocupa la parte baja: arriba queda libre para el reloj.
  const W = Math.max(w * 1.12, (h * 1.55) / razon);
  const H = W * razon;
  const x = LIENZO.ancho / 2 - W / 2;
  const y = LIENZO.suelo - H * 0.82;
  const estilo = `:root{${VARIABLES.map((v) => `${v}:${color(v)}`).join(';')}}
    .tierra{fill:var(--tierra)}.madera{fill:color-mix(in oklab,var(--madera),var(--tallo) var(--verdor,0%))}.cotiledon{fill:var(--tallo)}.yema{fill:var(--hoja-2)}.flores{fill:var(--petalo)}.flores circle{fill:var(--centro)}
    .t0{--tono:var(--hoja-0)}.t1{--tono:var(--hoja-1)}.t2{--tono:var(--hoja-2)}.t3{--tono:var(--hoja-3)}
    .umbra{fill:var(--umbra);opacity:.2}.vena,.veta{fill:none;stroke:var(--umbra);stroke-width:.5;stroke-linecap:round;opacity:.35}.veta{stroke-width:.9;opacity:.22}
    .hoja{fill:color-mix(in oklab,var(--tono),var(--hoja-seca) var(--seco))}.luces{fill:var(--luz)}.halo{opacity:.18}`;
  const [arriba, abajo] = [color(`--cielo-${cielo}-a`), color(`--cielo-${cielo}-b`)];
  const estrellas = cielo === 'noche' ? Array.from({ length: 60 }, (_, i) =>
    `<circle cx="${(x + ((i * 0.61803) % 1) * W).toFixed(1)}" cy="${(y + ((i * 0.38197 * 7.3) % 1) * H * 0.6).toFixed(1)}" r="${(0.3 + ((i * 37) % 10) / 22).toFixed(2)}" fill="#e6e3da" opacity="${(0.2 + ((i * 53) % 10) / 20).toFixed(2)}"/>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="${x} ${y} ${W} ${H}"><style>${estilo}</style>
    <defs><linearGradient id="c" x2="0" y2="1"><stop stop-color="${arriba}"/><stop offset="1" stop-color="${abajo}"/></linearGradient></defs>
    <rect x="${x}" y="${y}" width="${W}" height="${H}" fill="url(#c)"/>${estrellas}
    <rect x="${x}" y="${LIENZO.suelo}" width="${W}" height="${H}" fill="${color('--tierra')}"/>${dibujarArbol(m, { noche: cielo === 'noche' })}</svg>`;
}

export async function crearFondo(datos, hoy) {
  const dpr = Math.max(devicePixelRatio, 1);
  const vertical = screen.height >= screen.width;
  const ancho = Math.round(vertical ? Math.max(1080, screen.width * dpr) : Math.max(1920, screen.width * dpr));
  const alto = Math.round((ancho * screen.height) / screen.width);
  const estilo = getComputedStyle(document.documentElement);
  const texto = componerFondo(datos, hoy, ancho, alto, (v) => estilo.getPropertyValue(v).trim(), cieloDe(new Date()));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texto)}`;
  await img.decode();
  const lienzo = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
  lienzo.getContext('2d').drawImage(img, 0, 0, ancho, alto);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/png'));
}

export async function guardarFondo(datos, hoy) {
  try {
    const archivo = new File([await crearFondo(datos, hoy)], `raiz-arbol-${hoy}.png`, { type: 'image/png' });
    const url = URL.createObjectURL(archivo);
    Object.assign(document.createElement('a'), { href: url, download: archivo.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    avisar('Imagen guardada en tus descargas. Ábrela y elige «Usar como fondo de pantalla».', null, 8000);
  } catch {
    avisar('No se pudo crear la imagen en este navegador. Una captura de pantalla también sirve.');
  }
}
