// Dibujos de los visitantes. Todos miran a la derecha y tienen las patas en (0, 0).
// Colores apagados a propósito: deben sentirse parte del árbol, no pegatinas.

const p = (color, d) => `<path fill="${color}" d="${d}"/>`;
const c = (color, x, y, r) => `<circle fill="${color}" cx="${x}" cy="${y}" r="${r}"/>`;
const patas = (color = '#6b6058') =>
  `<path fill="none" stroke="${color}" stroke-width=".7" stroke-linecap="round" d="M-.8-3V0M1.4-3V0"/>`;
const ojo = (x = 5.7, y = -12.7, r = 0.65) => `${c('#16191a', x, y, r)}${c('#f2f0e8', x + 0.2, y - 0.25, 0.2)}`;

const CUERPO = 'M-6.500-4.800C-6-9.500-1.500-13 3-14C7.500-14 8.500-8.500 5.500-5C2.500-1.800-3-1.800-6.500-4.800Z';
const VIENTRE = 'M-4-3.300C0-1.700 4-2.500 6-5.600C7.400-8 6.800-10.500 5.400-10.600C4-9 2.500-6.300-4-3.300Z';
const ALA = 'M-9-4C-6.500-9.500-1.500-11.500 1.800-9.600C2.300-6.300-2.500-3.800-9-4Z';
const pico = (color, largo = 3.2, alto = 1) => p(color, `M8-${12.2 + alto}L${8 + largo}-11.900L7.900-${12 - alto}Z`);
const cola = (color, largo, ancho = 1.5) => p(color, `M-5-7L${-6 - largo}-${3.2 + ancho * 0.4}L${-5.6 - largo}-${3 - ancho}L-4-3.600Z`);

/** Pájaro de percha: cambia colores, cola y pico. */
const pajaro = ({ cuerpo, vientre, ala, cabeza = cuerpo, pico: cp = '#7a7268', largo = 6, extra = '', antes = '', lpico, apico }) =>
  cola(ala, largo) + antes + patas() + p(cuerpo, CUERPO) + p(vientre, VIENTRE) + c(cabeza, 4.8, -12, 3.7) + p(ala, ALA) + pico(cp, lpico, apico) + extra + ojo();

// Caja real de cada dibujo: x, y, ancho, alto (medidas en Chrome con getBBox).
const CAJAS = {
  copeton: [-12, -18, 23.2, 18], azulejo: [-12.5, -15.7, 23.7, 15.7], mirla: [-14.5, -15.7, 26.3, 15.7],
  toche: [-14, -15.7, 26, 15.7], tucaneta: [-14.5, -15.7, 31.1, 15.7], gallito: [-10, -18.9, 20.4, 18.9],
  barranquero: [-18.8, -15.7, 31.4, 24.5], carpintero: [-19.5, -18.7, 24.1, 27.7], colibri: [-12, -19.1, 28, 18.1],
  currucutu: [-6, -19.5, 12, 19.5], morfo: [-12.2, -16.4, 24.3, 15.2], condor: [-22.5, -12.3, 45, 12.3],
};

/** viewBox de proporción 4:3 con el ave en el centro, para el cuaderno. */
export function marco(id) {
  const [x, y, w, h] = CAJAS[id];
  const ancho = Math.max(30, w * 1.12, h * 1.12 * (4 / 3));
  const alto = ancho * 0.75;
  return [x + w / 2 - ancho / 2, y + h / 2 - alto / 2, ancho, alto].map((n) => n.toFixed(1)).join(' ');
}

export const AVES = {
  copeton: () => pajaro({
    cuerpo: '#94806a', vientre: '#cfc8bb', ala: '#6f5b48', cabeza: '#8b8a86', largo: 6,
    antes: p('#6e6c69', 'M1.800-14.500L3.500-18L7-15Z'),
    extra: p('#3b3532', 'M2-14.300C4-16.200 7-15.600 8.200-13.600L7.400-13.300C6-14.800 4-14.800 2.200-13.400Z') + p('#b0714c', 'M1.200-11.600C2-9.600 4-8.800 6-9L5.200-7.600C3-7.600 1-9 .6-11Z'),
  }),
  azulejo: () => pajaro({ cuerpo: '#8fb0bf', vientre: '#a9c2cb', ala: '#5d8ea8', cabeza: '#a3bfc9', largo: 6.5 }),
  mirla: () => pajaro({
    cuerpo: '#6d7172', vientre: '#7d8181', ala: '#575c5e', pico: '#d59a4a', largo: 8.5, lpico: 3.8,
    extra: `<circle cx="5.700" cy="-12.700" r="1.150" fill="none" stroke="#d59a4a" stroke-width=".500"/>`,
  }),
  toche: () => pajaro({
    cuerpo: '#d3ad4c', vientre: '#dfbf69', ala: '#596063', cabeza: '#d3ad4c', pico: '#596063', largo: 8, lpico: 4,
    extra: p('#596063', 'M5-14.200C7-14.800 8.400-13.500 8.300-11.500C8-9 6.800-8 5.300-8C5-10 4.300-12 5-14.200Z'),
  }),
  tucaneta: () => pajaro({
    cuerpo: '#6f9f5f', vientre: '#93b87c', ala: '#4e7f4c', cabeza: '#7aa86a', largo: 8.500, lpico: 0,
    extra: p('#596063', 'M7.600-14.300C11-15.600 15.500-14 16.600-10.200C13-11.800 10-11 7.700-10.200Z')
      + p('#d8b957', 'M7.600-14.300C11-15.600 15-14.200 16.300-11C13-13.200 10-13 7.700-12.500Z') + p('#ece7da', 'M7-14.600L7.900-14.400L7.900-10L7.100-9.900Z'),
  }),
  gallito: () => pajaro({
    cuerpo: '#d9764a', vientre: '#e08a5d', ala: '#565b5d', cabeza: '#d9764a', pico: '#d9a14a', largo: 4, lpico: 2,
    antes: '', extra: p('#e07f50', 'M1.200-11.500C.5-18 5-20.500 8.800-17.800C11-16 10.600-13 9.600-11.800C7.500-13.500 4-13.500 1.200-11.500Z') + p('#a8aaa8', 'M-7.500-5.200C-5.500-7.200-3-7.600-1.500-7C-2.500-5-5-4.500-7.500-5.200Z'),
  }),
  barranquero: () =>
    `<path fill="none" stroke="#4f8a80" stroke-width="1.100" d="M-5-5L-15 5"/><ellipse fill="#3f7f86" cx="-16" cy="6" rx="1.500" ry="2.500" transform="rotate(45 -16 6)"/>`
    + pajaro({
      cuerpo: '#6f9a6a', vientre: '#b59c62', ala: '#4f8a80', cabeza: '#58a3ab', pico: '#596063', largo: 3, lpico: 4.6, apico: 1.2,
      extra: p('#596063', 'M3.500-13.400C5.500-14 8-13.600 8.400-12.400C7-11.200 4.500-11 2.300-11.600Z') + p('#596063', 'M2.600-15C4-15.900 6-15.800 7-15C5.800-14.600 4-14.500 2.600-15Z'),
    }).replace('#16191a', '#a8482f'),
  carpintero: () => `<g transform="rotate(-62)">${cola('#596063', 5) + p('#596063', CUERPO) + p('#d9d4c6', VIENTRE) + c('#596063', 4.8, -12, 3.7)
    + p('#d9d4c6', 'M6-14.500C8-14.500 8.500-12 7.500-10.500C6-10 5-11 5-12.500Z') + p('#b8483c', 'M1.500-13.500C2.500-16.500 6-17 7.500-15C6-14.600 4.500-14 3-12.500Z') + p('#474d50', ALA) + pico('#7d8486', 4.6, 0.9) + ojo(6.2, -12.9)}</g>`,
  colibri: () => p('#4f7f6d', 'M-6-6L-12-2L-9.500-1L-4-4Z') + p('#5f9a7c', 'M-6-5.500C-4-10 0-13 4-13.500C7-13.500 7.500-10 5.500-7.800C2.500-4.500-2-3.500-6-5.500Z')
    + p('#c9cec2', 'M-2.500-4.600C1.500-4.600 5-7 6.200-10C4-8.500 1-6.500-2.500-4.600Z') + p('#8a6fa8', 'M4.500-10.800C6-10 7.400-10.800 7.800-12L5-12.500Z')
    + '<path fill="none" stroke="#87908f" stroke-width=".700" stroke-linecap="round" d="M7.600-13L16-14.500"/>'
    + `<g class="aleteo"><path fill="#8fb3a6" fill-opacity=".750" d="M1-10C-3-17-8-19.500-12-19C-9-14-5-9.500-1-8.500Z"/></g>` + ojo(5.6, -12.6, 0.6),
  currucutu: () => patas('#8a7a5c') + p('#8a7862', 'M-5.500-7C-6-14 -4.500-17.500-4.500-19.500L-1.800-17.600H1.800L4.500-19.500C4.500-17.500 6-14 5.500-7C5-2 -5-2-5.500-7Z')
    + p('#c4b69a', 'M-3-6.500C-3-10 3-10 3-6.500C3-3-3-3-3-6.500Z') + p('#6d5c49', 'M-5.600-9C-6.600-6-5.500-3.500-4-2.800C-3.400-5-3.800-8-5.600-9ZM5.600-9C6.600-6 5.500-3.500 4-2.800C3.400-5 3.800-8 5.600-9Z')
    + '<path stroke="#6d5c49" stroke-width=".500" d="M-1.500-7.500v1.500M0-6v1.500M1.500-7.500v1.500"/>'
    + c('#d8c9a4', -2.2, -14, 2.3) + c('#d8c9a4', 2.2, -14, 2.3) + `<g class="parpadeo">${c('#d9b24c', -2.1, -14, 1.5) + c('#d9b24c', 2.1, -14, 1.5) + c('#16191a', -2, -14, 0.8) + c('#16191a', 2, -14, 0.8)}</g>`
    + p('#4a4540', 'M-.8-12.800H.8L0-11Z'),
  morfo: () => `<g class="aleteo">${p('#5b8fb8', 'M0-8C2-15 9-18 12-15.500C13-12 8-8 0-7.500Z') + p('#4b7ba6', 'M0-7.500C6-8 10-5.500 8.500-2C6 .5 1.500-3 0-7Z')
    + p('#5b8fb8', 'M0-8C-2-15-9-18-12-15.500C-13-12-8-8 0-7.500Z') + p('#4b7ba6', 'M0-7.500C-6-8-10-5.500-8.500-2C-6 .5-1.500-3 0-7Z')
    + '<path fill="none" stroke="#4a5960" stroke-width=".900" d="M12-15.500C13-12 9-8.500 6-8M-12-15.500C-13-12-9-8.500-6-8"/>'}</g>`
    + '<path stroke="#737b7e" stroke-width="1.200" stroke-linecap="round" d="M0-11V-4"/><path fill="none" stroke="#737b7e" stroke-width=".400" d="M0-11L-1.800-14M0-11L1.800-14"/>',
  condor: () => p('#626a6e', 'M0-8C-6-13-14-13.500-22-10L-19-9.500L-22.500-7.500L-19-7.500L-21-5.500C-15-7-8-5-3-3.500L-2.500 0H2.500L3-3.500C8-5 15-7 21-5.500L19-7.500L22.500-7.500L19-9.500L22-10C14-13.500 6-13 0-8Z')
    + p('#c9ccca', 'M-5-9.300C-9-11-13-10.800-16-9.500C-12-9.300-8-8-5-6.500ZM5-9.300C9-11 13-10.800 16-9.500C12-9.300 8-8 5-6.500Z') + p('#e8e6de', 'M-1.900-8.600C-1-10 1-10 1.900-8.600L0-7.200Z') + c('#a8766c', 0, -10.3, 1.4),
};
