// El árbol es una función pura de los datos: con los mismos registros sale
// siempre el mismo árbol. Por eso no hay nada que se pueda "perder" ni que
// morir, y se puede volver a dibujar cualquier día del pasado.
//
//   una rama  = un hábito            una hoja = un día cumplido
//   una flor  = una revisión         raíces   = días en que registraste algo
//   una luciérnaga = una línea del día      un ave = algo que lograste
import { AVES } from './aves.js';
import { PUNTOS, cumplido, enPausa, indexar, sequedad } from './dominio.js';
import { llegadas, visitasDe } from './visitantes.js';

export const LIENZO = { ancho: 400, alto: 440, suelo: 372 };
const MAX_HOJAS = 170; // Por rama. Las más viejas ya se volvieron madera.
const RAD = Math.PI / 180;

/** Lugar de cada rama en el tronco: [altura relativa, ángulo desde la vertical]. */
const RANURAS = [
  [0.98, -9], [0.7, 54], [0.77, -55], [0.52, 70], [0.87, 31], [0.58, -72], [0.92, -31], [0.42, 76],
];
function ranura(n) {
  if (n < RANURAS.length) return RANURAS[n];
  const t = (n * 0.618) % 1;
  return [0.5 + 0.45 * t, (n % 2 ? 1 : -1) * (68 - 45 * t)];
}

/** Azar repetible: la misma semilla da siempre la misma forma. */
function azar(semilla) {
  let a = 2166136261;
  for (const c of semilla) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Crece rápido al principio y cada vez más despacio, sin detenerse. */
const crecer = (puntos, inicio, plenitud) => Math.log(1 + puntos / inicio) / Math.log(1 + plenitud / inicio);
const largoRama = (puntos) => (puntos > 0 ? 24 + 124 * crecer(puntos, 6, 1100) : 11);

/** Recorre una curva desde un punto. Lo ya crecido no cambia de forma al alargarse. */
function trazo(x, y, angulo, largo, { curva = 0, onda = 0, fase = 0, paso = 5 } = {}) {
  const pts = [{ x, y, a: angulo }];
  for (let d = 0; d < largo;) {
    const p = Math.min(paso, largo - d);
    d += p;
    const a = angulo * Math.exp(-curva * d) + onda * Math.sin(d / 17 + fase);
    const u = pts.at(-1);
    pts.push({ x: u.x + Math.sin(a * RAD) * p, y: u.y - Math.cos(a * RAD) * p, a });
  }
  return pts;
}

function puntoEn(pts, t) {
  const i = Math.min(pts.length - 1, Math.max(0, t * (pts.length - 1)));
  const [a, b] = [pts[Math.floor(i)], pts[Math.ceil(i)]];
  const f = i - Math.floor(i);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: b.a };
}

const n1 = (n) => Math.round(n * 10) / 10;

/** Convierte una curva en una silueta que se adelgaza hacia la punta. */
function silueta(pts, base, punta, pie = 0) {
  const izq = [];
  const der = [];
  pts.forEach((p, i) => {
    const t = i / (pts.length - 1);
    // El pie se ensancha un poco, solo se nota en el tronco.
    const g = (base + (punta - base) * t + pie * Math.exp(-t * 16)) / 2;
    const nx = Math.cos(p.a * RAD) * g;
    const ny = Math.sin(p.a * RAD) * g;
    izq.push(`${n1(p.x - nx)} ${n1(p.y - ny)}`);
    der.unshift(`${n1(p.x + nx)} ${n1(p.y + ny)}`);
  });
  return `M${izq.join('L')}L${der.join('L')}Z`;
}

/** Ramitas de una rama. Cada una brota al pasar cierto largo y no se mueve de ahí. */
function ramitas(h, eje, largo) {
  const r = azar(`${h.id}/ramitas`);
  const lista = [];
  for (let k = 0; k < 24; k++) {
    const brota = 11 + 8.5 * k + 3 * r();
    const vigor = 0.65 + 0.6 * r();
    const abre = 34 + 26 * r();
    const [fase, lado2] = [6 * r(), r() < 0.5 ? -1 : 1];
    if (largo <= brota + 3) break;
    const p = puntoEn(eje, brota / largo);
    const lado = k % 2 ? 1 : -1;
    const l = Math.min(40, 5 + (largo - brota) * 0.5) * vigor;
    const pts = trazo(p.x, p.y, p.a + lado * abre, l, { curva: 0.006, onda: 7, fase, paso: 4 });
    lista.push({ brota, pts, grosor: 0.7 + l * 0.045 });
    if (l > 17) {
      const q = puntoEn(pts, 0.5);
      const sub = trazo(q.x, q.y, q.a + lado2 * 42, l * 0.55, { onda: 6, fase, paso: 4 });
      lista.push({ brota: brota + 26, pts: sub, grosor: 0.9 });
    }
  }
  return lista;
}

function rama(h, tronco, propios, hasta, indice) {
  const [altura, angulo] = ranura(h.ranura);
  const puntos = propios.reduce((s, r) => s + PUNTOS[r.estado], 0);
  const largo = largoRama(puntos);
  const base = puntoEn(tronco.pts, altura);
  const r = azar(h.id);
  const eje = trazo(base.x, base.y, angulo + (r() - 0.5) * 10, largo, { curva: 0.0036, onda: 9, fase: 6 * r() });
  const lista = ramitas(h, eje, largo);
  const grosor = 1.3 + largo * 0.05;

  // Cada hoja elige entre las ramitas que ya existían el día en que nació.
  let acumulado = 0;
  const seco = sequedad(h, indice, hasta);
  const hojas = [];
  propios.forEach((reg, i) => {
    acumulado += PUNTOS[reg.estado];
    if (i < propios.length - MAX_HOJAS) return;
    const a = azar(reg.clave);
    const entonces = largoRama(acumulado);
    const disponibles = lista.filter((t) => t.brota + 3 < entonces);
    const cual = Math.floor(a() * (disponibles.length + 0.6));
    const p = cual < disponibles.length
      ? puntoEn(disponibles[cual].pts, 0.3 + 0.7 * a())
      : puntoEn(eje, 0.55 + 0.45 * a());
    const lado = a() < 0.5 ? -1 : 1;
    const giro = p.a + lado * (18 + 50 * a());
    hojas.push({
      clave: reg.clave, habito: h.id, fecha: reg.fecha, estado: reg.estado,
      x: n1(p.x), y: n1(p.y),
      // Al secarse, la hoja cuelga y se encoge un poco.
      giro: Math.round(giro + seco * 0.9 * ((giro >= 0 ? 150 : -150) - giro)),
      tam: n1((reg.estado === 'completo' ? 9.5 + 2.5 * a() : 5.6 + 1.2 * a()) * (1 - seco * 0.18)),
      tono: Math.floor(a() * 3),
    });
  });

  return {
    id: h.id, puntos, seco, total: propios.length, pausada: enPausa(h, hasta),
    eje, lista,
    madera: [silueta(eje, grosor, 0.9), ...lista.map((t) => silueta(t.pts, t.grosor, 0.5))].join(''),
    hojas,
  };
}

function raices(dias) {
  if (!dias) return [];
  const { ancho, suelo } = LIENZO;
  const g = crecer(dias, 5, 400);
  const r = azar('raices');
  const lista = [];
  [-62, 38, -18, 74, -84, 12, 56].forEach((lado, i) => {
    const [vigor, fase] = [0.75 + 0.4 * r(), 6 * r()];
    const l = (g * 1.25 - i * 0.09) * 104 * vigor;
    if (l < 6) return;
    // 180° es hacia abajo; las laterales corren casi a ras de suelo.
    const pts = trazo(ancho / 2 + lado * 0.04, suelo - 1, 180 - lado, l, { onda: 9, fase })
      .map((p) => ({ ...p, y: suelo - 1 + Math.min(58, (p.y - suelo + 1) * 0.62) }));
    lista.push(silueta(pts, 1.6 + g * 2.2, 0.4));
    if (l > 34) {
      const q = puntoEn(pts, 0.45);
      const hija = trazo(q.x, q.y, 180 - lado * 0.35, l * 0.38, { onda: 10, fase })
        .map((p) => ({ ...p, y: Math.min(suelo + 60, q.y + (p.y - q.y) * 0.6) }));
      lista.push(silueta(hija, 1.2, 0.3));
    }
  });
  return lista;
}

/** Calcula la forma del árbol tal como estaba en la fecha `hasta`. */
export function modelarArbol({ habitos, registros, revisiones, lineas = [], arribos }, hasta) {
  const visibles = registros.filter((r) => r.fecha <= hasta);
  const indice = indexar(visibles);
  const propios = new Map(habitos.map((h) => [h.id, []]));
  for (const r of visibles) if (cumplido(r)) propios.get(r.habito)?.push(r);
  for (const l of propios.values()) l.sort((a, b) => a.fecha.localeCompare(b.fecha));

  const total = [...propios.values()].flat().reduce((s, r) => s + PUNTOS[r.estado], 0);
  const talla = crecer(total, 14, 6500);
  const altoTronco = 44 + 122 * talla;
  const vivos = habitos.filter((h) => h.creado <= hasta);
  const tronco = {
    pts: trazo(LIENZO.ancho / 2, LIENZO.suelo + 2, 0, altoTronco, { onda: 5, fase: 0.6 }),
    base: 3 + 19 * talla,
  };
  const ramas = vivos.map((h) => rama(h, tronco, propios.get(h.id), hasta, indice));

  // Una flor por revisión, en la punta de alguna ramita.
  const conRamitas = ramas.filter((r) => r.lista.length);
  const flores = conRamitas.length === 0 ? [] : revisiones
    .filter((r) => r.semana <= hasta)
    .map((r) => {
      const a = azar(`flor/${r.semana}`);
      const duena = conRamitas[Math.floor(a() * conRamitas.length)];
      const p = puntoEn(duena.lista[Math.floor(a() * duena.lista.length)].pts, 1);
      return { semana: r.semana, x: n1(p.x), y: n1(p.y), giro: Math.round(a() * 72) };
    });

  // La cámara se acerca cuando es un brote y se aleja a medida que crece.
  let cima = LIENZO.suelo - altoTronco;
  let lado = 60;
  for (const r of ramas) {
    for (const p of [...r.eje, ...r.lista.map((t) => t.pts.at(-1))]) {
      cima = Math.min(cima, p.y);
      lado = Math.max(lado, Math.abs(p.x - LIENZO.ancho / 2));
    }
  }
  const dias = new Set(visibles.map((r) => r.fecha)).size;
  const bajo = 34 + 32 * Math.min(1, crecer(dias, 5, 200)); // Espacio para las raíces que ya existen.
  const alto = Math.max(160, LIENZO.suelo - cima + 12 + bajo);
  const ancho = Math.max(alto * 0.9, lado * 2 + 34);
  const vista = [n1(LIENZO.ancho / 2 - ancho / 2), n1(LIENZO.suelo + bajo - alto), n1(ancho), n1(alto)];

  // Aves y luciérnagas guardan proporción con la vista, no con el árbol: así se
  // reconocen igual sobre un brote que sobre una copa grande.
  const talle = alto / 330;
  const presentes = visitasDe(arribos ?? llegadas({ habitos, registros, revisiones, lineas }), hasta);
  const visitas = posar(presentes, ramas, tronco, { cima, talle, vista, hasta });
  const luces = lineas.filter((l) => l.texto && l.fecha <= hasta)
    .sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 14)
    .map((l) => {
      const a = azar(`luz/${l.fecha}`);
      const g = a() * 2 * Math.PI;
      const centro = (cima + LIENZO.suelo) / 2;
      return {
        fecha: l.fecha, fase: n1(a() * 5), r: n1(1.7 * talle),
        x: n1(LIENZO.ancho / 2 + Math.cos(g) * ancho * (0.24 + 0.2 * a())),
        y: n1(Math.min(LIENZO.suelo - 8 * talle, centro + Math.sin(g) * (LIENZO.suelo - cima) * 0.46)),
      };
    });

  return {
    visitas, luces, talle,
    vista, tronco: silueta(tronco.pts, tronco.base, Math.max(1.6, tronco.base * 0.45), tronco.base * 0.7),
    ramas, flores, raices: raices(dias),
    hojas: ramas.reduce((s, r) => s + r.total, 0),
  };
}

/** Da a cada visitante un lugar propio: el carpintero en el tronco, el cóndor en el cielo. */
function posar(ids, ramas, tronco, { cima, talle, vista, hasta }) {
  const con = ramas.filter((r) => r.eje.length > 3);
  const ocupados = [];
  return ids.map((id) => {
    const a = azar(`${id}/${hasta}`);
    if (id === 'condor') return { id, x: n1(vista[0] + vista[2] * 0.76), y: n1(cima + 16 * talle), escala: n1(talle * 9) / 10, gira: 1 };
    if (id === 'carpintero') {
      const q = puntoEn(tronco.pts, 0.42);
      return { id, x: n1(q.x - tronco.base * 0.36), y: n1(q.y), escala: n1(talle * 9) / 10, gira: 1 };
    }
    let mejor = null;
    for (let i = 0; i < 14; i++) {
      const r = con[Math.floor(a() * con.length)];
      const q = r ? puntoEn(r.eje, 0.35 + 0.6 * a()) : puntoEn(tronco.pts, 1);
      // Se queda con el lugar más alejado de los demás.
      const lejos = ocupados.reduce((m, o) => Math.min(m, Math.hypot(o.x - q.x, o.y - q.y)), 999);
      if (!mejor || lejos > mejor.lejos) mejor = { x: q.x, y: q.y, lejos };
    }
    ocupados.push(mejor);
    const vuela = id === 'colibri' || id === 'morfo';
    const gira = mejor.x > LIENZO.ancho / 2 ? 1 : -1;
    return { id, x: n1(mejor.x + (vuela ? gira * 14 * talle : 0)), y: n1(mejor.y - (vuela ? 7 * talle : 0)), escala: Math.round(talle * 105) / 100, gira };
  });
}

// ---------- Dibujo ----------

const formaHoja = (t) => `M0 0C${n1(t * 0.48)} ${n1(-t * 0.28)} ${n1(t * 0.36)} ${n1(-t * 0.8)} 0 ${n1(-t)}C${n1(-t * 0.36)} ${n1(-t * 0.8)} ${n1(-t * 0.48)} ${n1(-t * 0.28)} 0 0`;
const PETALOS = [0, 72, 144, 216, 288]
  .map((g) => `<ellipse rx="1.5" ry="2.3" cy="-2.4" transform="rotate(${g})"/>`).join('');

/**
 * SVG interior del árbol. No contiene ningún texto escrito por la persona,
 * así que es seguro insertarlo como HTML.
 */
export function dibujarArbol(modelo, { nueva = null, resaltar = null, elegida = null, noche = false, llegando = null, sinVisitas = false } = {}) {
  const partes = [
    `<g class="raices">${modelo.raices.map((d) => `<path d="${d}"/>`).join('')}</g>`,
    `<path class="madera" d="${modelo.tronco}"/>`,
  ];
  const apagada = (r) => (resaltar && resaltar !== r.id ? ' apagada' : '');
  for (const r of modelo.ramas) partes.push(`<path class="madera${apagada(r)}" d="${r.madera}"/>`);
  for (const r of modelo.ramas) {
    const hojas = r.hojas.map((h) => {
      const clases = `hoja t${h.tono}${h.clave === nueva ? ' nueva' : ''}${h.clave === elegida ? ' elegida' : ''}`;
      return `<g transform="translate(${h.x} ${h.y}) rotate(${h.giro})"><path class="${clases}" d="${formaHoja(h.tam)}"/></g>`;
    }).join('');
    partes.push(`<g class="follaje${apagada(r)}" style="--seco:${Math.round(r.seco * 100)}%">${hojas}</g>`);
  }
  partes.push(`<g class="flores${resaltar ? ' apagada' : ''}">${modelo.flores.map((f) =>
    `<g transform="translate(${f.x} ${f.y}) rotate(${f.giro})">${PETALOS}<circle r="1.1"/></g>`).join('')}</g>`);
  if (noche) {
    partes.push(`<g class="luces">${modelo.luces.map((l) =>
      `<g style="animation-delay:-${l.fase}s"><circle class="halo" cx="${l.x}" cy="${l.y}" r="${n1(l.r * 3.2)}"/><circle cx="${l.x}" cy="${l.y}" r="${l.r}"/></g>`).join('')}</g>`);
  }
  if (!sinVisitas) {
    partes.push(modelo.visitas.map((v, i) =>
      `<g transform="translate(${v.x} ${v.y}) scale(${v.escala * v.gira} ${v.escala})"><g class="ave ave-${v.id}${resaltar ? ' apagada' : ''}${v.id === llegando ? ' llegando' : ''}" style="--turno:${i}">${AVES[v.id]()}</g></g>`).join(''));
  }
  return partes.join('');
}

/** Hoja o flor más cercana a un punto del dibujo, o null si no hay ninguna a mano. */
export function masCercana(modelo, x, y, radio, noche = false) {
  let mejor = null;
  let d = radio;
  const probar = (cosa, cx, cy) => {
    const dist = Math.hypot(cx - x, cy - y);
    if (dist < d) [mejor, d] = [cosa, dist];
  };
  for (const r of modelo.ramas) {
    for (const h of r.hojas) {
      const a = h.giro * RAD;
      probar({ hoja: h }, h.x + Math.sin(a) * h.tam / 2, h.y - Math.cos(a) * h.tam / 2);
    }
  }
  for (const f of modelo.flores) probar({ flor: f }, f.x, f.y);
  // Aves y luciérnagas están delante: si el toque cae sobre una, gana.
  for (const l of noche ? modelo.luces : []) if (Math.hypot(l.x - x, l.y - y) < radio * 0.7) mejor = { luz: l };
  for (const v of modelo.visitas) {
    const centro = v.y - (v.id === 'carpintero' ? 3 : 8) * v.escala;
    if (Math.hypot(v.x - x, centro - y) < Math.max(radio * 0.75, 11 * v.escala)) mejor = { visita: v };
  }
  return mejor;
}
