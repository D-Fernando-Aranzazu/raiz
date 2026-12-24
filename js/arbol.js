// El árbol es una función pura de los datos: con los mismos registros sale
// siempre el mismo árbol. Por eso no hay nada que se pueda "perder" ni que
// morir, y se puede volver a dibujar cualquier día del pasado.
//
//   una rama  = un hábito            una hoja = un día cumplido
//   una flor  = una revisión         raíces   = días en que registraste algo
//   una luciérnaga = una línea del día      un ave = algo que lograste
//
// Cómo crece: cada rama tiene un esqueleto fijo de brazos, ramitas y nudos. Cada
// hoja ocupa un nudo que ya había brotado el día en que nació, y la madera solo
// se dibuja hasta donde hubo hojas. Por eso no hay palos pelados ni saltos.
// Nace como un brote verde con las dos hojas de la semilla y se hace madera con los días.
import { AVES } from './aves.js';
import { PUNTOS, cumplido, enPausa, indexar, sequedad } from './dominio.js';
import { llegadas, visitasDe } from './visitantes.js';

export const LIENZO = { ancho: 400, alto: 440, suelo: 372 };
const MAX_HOJAS = 170; // Por rama. Las más viejas ya se volvieron madera.
const RAD = Math.PI / 180;

/**
 * Lugar de cada rama en el tronco: [altura relativa, ángulo hacia el que se abre, alcance].
 * Las de abajo llegan más lejos que la guía: de ahí sale la copa ancha, de samán.
 */
const RANURAS = [
  [1, -7, 0.56], [0.87, 32, 0.9], [0.8, -39, 0.98], [0.6, 65, 1.22], [0.67, -68, 1.22], [0.95, 15, 0.56], [0.93, -23, 0.66], [0.72, 52, 1.1],
];
function ranura(n) {
  if (n < RANURAS.length) return RANURAS[n];
  const t = (n * 0.618) % 1;
  return [0.58 + 0.38 * t, (n % 2 ? 1 : -1) * (70 - 54 * t), 1.25 - 0.65 * t];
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
const largoRama = (puntos) => (puntos > 0 ? 13 + 132 * crecer(puntos, 12, 1000) : 9);
/** Qué tan tierno está un tallo: 1 recién nacido, 0 ya es madera. */
const ternura = (puntos, madura) => Math.max(0, 1 - puntos / madura);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Curvas ----------

/**
 * Recorre una curva. `angulo(d)` da la dirección a cada distancia, así que lo ya
 * crecido no cambia de forma al alargarse; `grosor(t, d)` es el ancho.
 */
function trazo(x, y, angulo, largo, grosor, paso = largo < 45 ? 3 : 5) {
  const pts = [{ x, y, d: 0, a: angulo(0), g: grosor(0, 0) }];
  for (let d = 0; d < largo - 0.01;) {
    const p = Math.min(paso, largo - d);
    const a = angulo(d + p / 2) * RAD;
    d += p;
    const u = pts.at(-1);
    pts.push({ x: u.x + Math.sin(a) * p, y: u.y - Math.cos(a) * p, d, a: angulo(d), g: grosor(d / largo, d) });
  }
  return pts;
}

/** Punto de una curva a cierta distancia de su comienzo. */
function puntoA(pts, d) {
  const i = limitar(Math.floor(d / pts[1].d), 0, pts.length - 2);
  const [a, b] = [pts[i], pts[i + 1]];
  const f = limitar((d - a.d) / (b.d - a.d), 0, 1);
  const m = (k) => a[k] + (b[k] - a[k]) * f;
  return { x: m('x'), y: m('y'), a: m('a'), g: m('g'), d };
}
const puntoEn = (pts, t) => puntoA(pts, t * pts.at(-1).d);

const n1 = (n) => Math.round(n * 10) / 10;
const par = ([x, y]) => `${n1(x)} ${n1(y)}`;

/** Punto corrido hacia un lado de la curva, medido en anchos: ±0,5 es el borde. */
const orilla = (p, u) => [p.x + Math.cos(p.a * RAD) * p.g * u, p.y + Math.sin(p.a * RAD) * p.g * u];

/** Une puntos con curvas que pasan por los puntos medios. */
function suave(ps) {
  let d = '';
  for (let i = 1; i < ps.length - 1; i++) {
    const [p, q] = [ps[i], ps[i + 1]];
    d += `Q${par(p)} ${par(i === ps.length - 2 ? q : [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])}`;
  }
  return d || `L${par(ps.at(-1))}`;
}

/** Franja entre dos orillas de una curva. */
function franja(pts, izq, der, punta = 'L', panza = '') {
  const a = pts.map((p) => orilla(p, izq(p)));
  const b = pts.map((p) => orilla(p, der(p))).reverse();
  return `M${par(a[0])}${suave(a)}${punta}${par(b[0])}${suave(b)}${panza}Z`;
}
/** La silueta entera, con la punta redondeada. */
function silueta(pts) {
  const r = Math.round(pts.at(-1).g * 50) / 100;
  return franja(pts, () => -0.5, () => 0.5, `A${r} ${r} 0 0 1 `);
}
/** Lado en sombra: la luz llega de arriba a la izquierda. Se funde al comienzo de la rama. */
const umbra = (pts, lado, funde) => franja(pts, (p) => lado * (0.5 - 0.42 * (funde ? Math.min(1, p.d / funde) : 1)), () => lado * 0.5);

/** Dirección de un brote: sale pegado a su madre y se abre en curva hasta `rumbo`. */
const apertura = (desde, rumbo, radio) => (d) => desde + (rumbo - desde) * (1 - Math.exp(-d / radio));
/** Nace dentro del borde de la madre, así la unión no tiene escalón. */
const nacer = (p, lado, g) => orilla(p, lado * Math.max(0, 0.5 - (0.5 * g) / p.g));

// ---------- Ramas ----------

const MAX_BRAZO = 56;
const MAX_RAMITA = 19;
const POR_BRAZO = 0.74; // Lo que crece un brazo por cada unidad que crece la rama.
const POR_RAMITA = 0.8;

/** Brazos, ramitas y nudos de una rama, con el largo de rama en que brota cada nudo. */
function esqueleto(id, amplio) {
  const r = azar(`${id}/esqueleto`);
  const lado0 = r() < 0.5 ? -1 : 1;
  const brote = (extra) => ({ nudos: [], ocupa: [], sigue: 0, usado: 0, desde: null, ...extra });
  const eje = brote({ peso: 0.5 });
  for (let d = 12.5, i = 0; d < 230; d += 6.5, i++) eje.nudos.push({ d, lado: i % 2 ? 1 : -1, nace: d });
  const brazos = [];
  for (let k = 0, brota = 12; brota < 190; k++, brota += 9 + 4.5 * r()) {
    const vigor = (0.78 + 0.4 * r()) * amplio;
    const tope = MAX_BRAZO * vigor;
    const cuando = (largo) => brota + largo / (POR_BRAZO * vigor);
    const b = brote({ brota, lado: k % 2 ? lado0 : -lado0, abre: 40 + 18 * r(), fase: 6 * r(), fondo: k % 3 === 2, ramitas: [], peso: 0.8 });
    for (let d = 5.5, i = 0; d < tope; d += 5.4, i++) b.nudos.push({ d, lado: i % 2 ? 1 : -1, nace: cuando(d) });
    for (let sale = 8 + 4 * r(), i = 0; sale < tope - 6; sale += 6.4 + 2.2 * r(), i++) {
      const t = brote({ sale, lado: (i % 2 ? 1 : -1) * b.lado, abre: 36 + 20 * r(), fase: 6 * r(), fondo: b.fondo || r() < 0.36, peso: 1 });
      const largo = Math.min(MAX_RAMITA, (tope - sale) * POR_RAMITA + 5) * (0.8 + 0.4 * r());
      for (let d = 4.6, j = 0; d < largo; d += 3.5, j++) t.nudos.push({ d, lado: j % 2 ? 1 : -1, nace: cuando(sale + Math.max(0, d - 4) / POR_RAMITA) });
      t.madre = b;
      b.ramitas.push(t);
    }
    brazos.push(b);
  }
  return { eje, brazos, brotes: [eje, ...brazos.flatMap((b) => [b, ...b.ramitas])], fase: 6 * r(), sesgo: (r() - 0.5) * 8 };
}

/**
 * Reparte las hojas en los nudos. Cada una mira solo a las anteriores, así que
 * una hoja nueva nunca mueve a las que ya estaban.
 */
function repartir(propios, { brotes }, alcance) {
  const puestas = [];
  let puntos = 0;
  propios.forEach((reg, i) => {
    puntos += PUNTOS[reg.estado];
    const largo = 13 + (largoRama(puntos) - 13) * alcance;
    const a = azar(reg.clave);
    const viva = (b, k) => b.ocupa[k] !== undefined && b.ocupa[k] > i - MAX_HOJAS;
    let total = 0;
    let elegido = null;
    let proximo = null; // Si no hay sitio, la rama se estira hasta el nudo que seguía.
    for (const b of brotes) {
      // El primer nudo libre, dando la vuelta: donde cayó una hoja vieja sale otra.
      const n = b.nudos.length;
      if (!n) continue;
      let k = b.sigue % n;
      for (let v = 0; v < n && viva(b, k); v++) k = (k + 1) % n;
      if (viva(b, k)) continue;
      if (b.nudos[k].nace > largo) {
        if (!proximo || b.nudos[k].nace < proximo[0].nudos[proximo[1]].nace) proximo = [b, k];
        continue;
      }
      // Se prefieren los ramilletes ya empezados y los brotes tiernos.
      const w = b.peso * (b.sigue ? 1.7 : 1) * (0.25 + Math.exp((b.nudos[k].nace - largo) / 22));
      total += w;
      if (a() * total < w) elegido = [b, k];
    }
    const [b, k] = elegido ?? proximo;
    b.ocupa[k] = i;
    b.sigue = k + 1;
    b.usado = Math.max(b.usado, b.nudos[k].d);
    b.desde ??= reg.fecha;
    puestas.push({ reg, b, k, a });
  });
  return { puestas: puestas.slice(-MAX_HOJAS), puntos };
}

/** Lo que se sabe de una rama antes de colocarla en el tronco. */
function brotar(h, propios) {
  const esq = esqueleto(h.id, h.ranura === 0 ? 1.3 : 1); // La guía es corta y de brazos largos: redondea la copa.
  const [altura, angulo, vuelo] = ranura(h.ranura);
  const { puestas, puntos } = repartir(propios, esq, vuelo);
  const alcance = Math.max(esq.eje.usado, ...esq.brazos.map((b) => {
    b.largo = Math.max(b.usado, ...b.ramitas.map((t) => (t.usado ? t.sale : 0)));
    return b.largo ? b.brota : 0;
  }));
  const largo = Math.max(9, alcance + 2.5);
  return { h, esq, puestas, puntos, largo, altura, vuelo, angulo: angulo + esq.sesgo, grosor: 0.8 + largo * 0.058 };
}

function rama({ h, esq, puestas, puntos, largo, altura, vuelo, angulo, grosor }, tronco, total, hasta, indice) {
  const lado = angulo < 0 ? -1 : 1;
  const p = puntoA(tronco.pts, altura * tronco.largo);
  const [x, y] = nacer(p, altura === tronco.tope ? 0 : lado, grosor);
  const abrir = apertura(p.a, angulo, 7 + grosor);
  // Sube y luego se tiende hacia afuera, como un samán. En cada horqueta se desvía
  // un poco hacia el otro lado.
  const rumbo = (d) => abrir(d) * (1 + (Math.abs(angulo) < 60 ? 0.55 : 0.1) * Math.min(1, d / 120)) + 6 * Math.sin(d / 19 + esq.fase) * Math.min(1, d / 20)
    - esq.brazos.reduce((s, b) => (d > b.brota ? s + b.lado * 9 * (1 - Math.exp((b.brota - d) / 8)) : s), 0);
  const eje = trazo(x, y, rumbo, largo, (t) => 0.8 + (grosor - 0.8) * (1 - t) ** 0.85);
  esq.eje.pts = eje;

  const dibujados = [esq.eje];
  const extender = (b, madre, sale, l, max, radio) => {
    const q = puntoA(madre, sale);
    const g = Math.min(max, 0.8 + l * 0.055, q.g * 0.8);
    // Los brazos bajos no cuelgan: buscan la horizontal y luego la luz.
    const abre = apertura(q.a, limitar(q.a + b.lado * b.abre, -100, 100), radio);
    b.pts = trazo(...nacer(q, b.lado, g), (d) => abre(d) * (1 - 0.004 * d) + 9 * Math.sin(d / 11 + b.fase) * Math.min(1, d / 12), l, (t) => 0.55 + (g - 0.55) * (1 - t));
    dibujados.push(b);
  };
  for (const b of esq.brazos) {
    if (!b.largo) continue;
    extender(b, eje, b.brota, b.largo + 1.2, 4, 8);
    for (const t of b.ramitas) if (t.usado) extender(t, b.pts, t.sale, t.usado + 0.8, 1.6, 4);
  }

  // La luz se mide por brazo y por ramita: los de arriba claros, los de abajo, los de adentro y los de atrás en sombra.
  const claridad = (b) => Math.cos((puntoEn(b.pts, 0.6).a + 38) * RAD);
  for (const b of dibujados) {
    const brazo = b.madre ?? b;
    b.luz = 0.62 * claridad(brazo) + 0.38 * claridad(b) - (b.fondo ? 1.1 : 0) - 0.6 * Math.max(0, 1 - (brazo.brota ?? 99) / (55 * vuelo)) + 0.04;
  }

  const seco = sequedad(h, indice, hasta);
  const hojas = puestas.map(({ reg, b, k, a }) => {
    const nudo = b.nudos[k];
    const q = puntoA(b.pts, nudo.d);
    const [hx, hy] = orilla(q, nudo.lado * 0.3);
    const giro = q.a + nudo.lado * (60 - 6 * Math.min(k, 5) + 16 * (a() - 0.5));
    // Tono según la luz que recibe el ramillete, no la hoja suelta: así la copa tiene volumen.
    const luz = b.luz + 0.6 * (a() - 0.5);
    return {
      clave: reg.clave, habito: h.id, fecha: reg.fecha, estado: reg.estado, fondo: Boolean(b.fondo),
      x: n1(hx), y: n1(hy),
      // Al secarse, la hoja cuelga y se encoge un poco.
      giro: Math.round(giro + seco * 0.8 * ((giro >= 0 ? 150 : -150) - giro)),
      tam: n1((reg.estado === 'completo' ? 9.2 + 2.2 * a() : 5.5 + 1.1 * a()) * (1 - seco * 0.18)),
      luz: b.luz, tono: luz > 0.7 ? 1 : luz > 0.1 ? 0 : luz > -0.6 ? 2 : 3,
      forma: Math.floor(a() * FORMAS.length),
    };
  });

  return {
    id: h.id, altura, puntos, seco, verdor: (ternura(puntos, 34) + tronco.verdor) / 2, total, pausada: enPausa(h, hasta),
    eje, brotes: dibujados,
    // Dónde queda más o menos una ramita, sin depender de cuánto haya crecido el árbol.
    croquis: ({ madre: b, sale, lado: l, abre }) => {
      const g = angulo * (1 + b.brota / 400);
      const tramos = [[g, b.brota], [g + b.lado * b.abre * 0.85, sale], [g + b.lado * b.abre + l * abre * 0.8, 13]];
      return tramos.reduce((p, [a, d]) => ({ x: p.x + Math.sin(a * RAD) * d, y: p.y - Math.cos(a * RAD) * d }), { x: 0, y: -76 * altura });
    },
    madera: dibujados.map((b) => silueta(b.pts)).join(''),
    umbra: umbra(eje, angulo < -30 ? -1 : 1, altura === tronco.tope ? 0 : 14),
    yema: total ? null : { x: n1(eje.at(-1).x), y: n1(eje.at(-1).y), giro: Math.round(eje.at(-1).a) },
    hojas,
  };
}

/** Raíces: [lugar en el pie, ángulo al salir, ángulo final, largo]. */
const RAICES = [
  [0.1, 172, 158, 50], [-0.8, -118, -99, 112], [0.8, 116, 97, 104], [-0.4, -146, -120, 74],
  [0.45, 140, 118, 78], [-0.1, -170, -158, 48], [0.65, 124, 104, 62], [-0.65, -128, -108, 58],
];
function raices(dias, pie) {
  if (!dias) return [];
  const g = crecer(dias, 14, 400);
  const r = azar('raices');
  const lista = [];
  RAICES.forEach(([lugar, sale, llega, max], i) => {
    const [vigor, fase] = [0.85 + 0.25 * r(), 6 * r()];
    const l = max * vigor * Math.min(1, 0.12 + g * 1.1 - i * 0.07);
    if (l < 5) return;
    const ancho = Math.max(1.1, Math.min(pie * 0.36, 1 + l * 0.085));
    const abre = apertura(sale, llega, 26);
    const adelgaza = (g0) => (t) => 0.4 + (g0 - 0.4) * (1 - t) ** 1.5;
    const pts = trazo(LIENZO.ancho / 2 + lugar * (pie - ancho) / 2, LIENZO.suelo - 1, (d) => abre(d) + 9 * Math.sin(d / 12 + fase), l, adelgaza(ancho));
    lista.push(silueta(pts));
    for (const [t, lado] of [[0.3, 1], [0.55, -1], [0.75, 1]]) {
      const suyo = l * 0.42 * (1 - t * 0.5);
      if (suyo < 7) continue;
      const q = puntoEn(pts, t);
      const s = lado * (i % 2 ? 1 : -1);
      const hija = apertura(q.a, limitar(Math.abs(q.a + s * 36), 96, 180) * Math.sign(q.a), 7);
      lista.push(silueta(trazo(q.x, q.y, (d) => hija(d) + 8 * Math.sin(d / 8 + fase), suyo, adelgaza(q.g * 0.6))));
    }
  });
  return lista;
}

/** El tronco lleva la madera de todas sus ramas: su ancho sale de ellas. */
function crearTronco(brotes, total) {
  const tope = brotes.length ? Math.max(...brotes.map((b) => b.altura)) : 1;
  const guia = brotes.find((b) => b.altura === tope);
  // Con una sola rama el tronco se queda bajo; lo que lo levanta es sostener a varias.
  const compania = Math.min(1, crecer(total - (guia?.puntos ?? 0), 40, 900));
  const tierno = ternura(total, 60);
  const largo = 22 + 70 * crecer(total, 50, 6500) * (0.45 + 0.55 * compania);
  const arriba = guia?.grosor ?? 0.9;
  const base = limitar(Math.hypot(...brotes.map((b) => b.grosor)) * 1.08, 1.8, 30);
  const pie = base * (0.5 + 0.5 * Math.min(1, base / 16));
  const pts = trazo(LIENZO.ancho / 2, LIENZO.suelo, (d) => (9 + 9 * tierno) * Math.sin(d / (17 - 8 * tierno) + 0.5) * Math.exp(-d / 70), largo * tope,
    (t, d) => arriba + (base - arriba) * (1 - t) + pie * Math.exp(-d / (3 + base * 0.32)), limitar((largo * tope) / 16, 1.5, 5));
  return { pts, tope, largo, base, ancho: pts[0].g, verdor: tierno };
}

/** Las dos hojas de la semilla. No son días: se encogen a medida que salen las de verdad. */
function cotiledones({ pts }, total) {
  const tam = 9.5 * ternura(total, 40);
  if (tam < 3.5) return [];
  const p = puntoA(pts, pts.at(-1).d * 0.52);
  return [-1, 1].map((l) => ({ x: n1(p.x), y: n1(p.y), giro: Math.round(p.a + l * 62), tam: n1(l < 0 ? tam * 0.93 : tam), lado: l }));
}

/** Vetas de la corteza: siguen el tronco y aparecen cuando engrosa. */
function vetas({ pts, base }) {
  const r = azar('corteza');
  const total = pts.at(-1).d;
  return Array.from({ length: limitar(Math.floor((base - 7) / 2), 0, 8) }, (_, i) => {
    const [u, desde, hasta] = [-0.36 + 0.72 * ((i * 0.618 + 0.2) % 1), 0.03 + 0.45 * r(), 0.3 + 0.4 * r()];
    const ps = [0, 0.33, 0.66, 1].map((t) => orilla(puntoA(pts, total * Math.min(0.95, desde + hasta * t)), u + 0.05 * (r() - 0.5)));
    return `M${par(ps[0])}${suave(ps)}`;
  }).join('');
}

/**
 * Una flor por revisión, lejos de las anteriores. La distancia se mide sobre el
 * esqueleto y no sobre el dibujo: así, al crecer el árbol, ninguna cambia de ramita.
 */
function florecer(revisiones, ramas, hasta) {
  if (!ramas.length) return [];
  const puestas = [];
  const sitios = ramas.flatMap((m) => m.brotes.filter((b) => b.madre && b.desde).map((b) => ({ b, ...m.croquis(b), lejos: 60, vistas: 0 })));
  return revisiones.filter((r) => r.semana <= hasta).sort((a, b) => a.semana.localeCompare(b.semana)).map((r) => {
    const a = azar(`flor/${r.semana}`);
    let mejor = null;
    let puntaje = -Infinity;
    for (const s of sitios) {
      if (s.b.desde > r.semana) continue;
      for (; s.vistas < puestas.length; s.vistas++) s.lejos = Math.min(s.lejos, Math.hypot(puestas[s.vistas].x - s.x, puestas[s.vistas].y - s.y));
      const p = s.lejos + 14 * a() - (s.b.fondo ? 6 : 0);
      if (p > puntaje) [mejor, puntaje] = [s, p];
    }
    if (mejor) puestas.push(mejor);
    const p = (mejor?.b ?? ramas[0].brotes[0]).pts.at(-1);
    return { semana: r.semana, x: n1(p.x), y: n1(p.y), giro: Math.round(a() * 72), tam: Math.round(62 + 18 * a()) / 100 };
  });
}

/** Calcula la forma del árbol tal como estaba en la fecha `hasta`. */
export function modelarArbol({ habitos, registros, revisiones, lineas = [], arribos }, hasta) {
  const visibles = registros.filter((r) => r.fecha <= hasta);
  const indice = indexar(visibles);
  const propios = new Map(habitos.map((h) => [h.id, []]));
  for (const r of visibles) if (cumplido(r)) propios.get(r.habito)?.push(r);
  for (const l of propios.values()) l.sort((a, b) => a.fecha.localeCompare(b.fecha));

  const brotes = habitos.filter((h) => h.creado <= hasta).map((h) => brotar(h, propios.get(h.id)));
  const total = brotes.reduce((s, b) => s + b.puntos, 0);
  const tronco = crearTronco(brotes, total);
  const ramas = brotes.map((b) => rama(b, tronco, propios.get(b.h.id).length, hasta, indice));
  const flores = florecer(revisiones, ramas, hasta);

  // La cámara se acerca cuando es un brote y se aleja a medida que crece.
  let cima = tronco.pts.at(-1).y;
  let lado = 32;
  for (const { pts } of ramas.flatMap((r) => r.brotes)) {
    const p = pts.at(-1);
    cima = Math.min(cima, p.y);
    lado = Math.max(lado, Math.abs(p.x - LIENZO.ancho / 2));
  }
  const dias = new Set(visibles.map((r) => r.fecha)).size;
  const bajo = 26 + 38 * Math.min(1, crecer(dias, 5, 300)); // Espacio para las raíces que ya existen.
  const alto = Math.max(88, LIENZO.suelo - cima + 14 + bajo);
  const ancho = Math.max(alto * 0.9, lado * 2 + 30);
  const vista = [n1(LIENZO.ancho / 2 - ancho / 2), n1(LIENZO.suelo + bajo - alto), n1(ancho), n1(alto)];

  // Aves y luciérnagas guardan proporción con la vista, no con el árbol: así se
  // reconocen igual sobre un brote que sobre una copa grande.
  const talle = alto / 330;
  // En un brote cabe un ave; en un árbol, tres.
  const cupo = total < 24 ? 1 : total < 60 ? 2 : 3;
  const presentes = visitasDe(arribos ?? llegadas({ habitos, registros, revisiones, lineas }), hasta).slice(0, cupo);
  const visitas = posar(presentes, ramas, flores, tronco, { cima, talle, vista, hasta });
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
    visitas, luces, talle, vista,
    // La base va redondeada bajo tierra, para que no se vea un corte.
    tronco: franja(tronco.pts, () => -0.5, () => 0.5, brotes.length ? 'L' : 'A.5 .5 0 0 1 ',
      `Q${LIENZO.ancho / 2} ${n1(LIENZO.suelo + tronco.ancho * 0.16 + 1)} ${par(orilla(tronco.pts[0], -0.5))}`), umbra: umbra(tronco.pts, 1, 2 + tronco.base * 0.9), vetas: vetas(tronco),
    ramas, flores, raices: raices(dias, tronco.ancho), verdor: tronco.verdor, semilla: cotiledones(tronco, total),
    hojas: ramas.reduce((s, r) => s + r.total, 0),
  };
}

/** Da a cada visitante un lugar propio: el carpintero en el tronco, el cóndor en el cielo. */
function posar(ids, ramas, flores, tronco, { cima, talle, vista, hasta }) {
  const con = ramas.filter((r) => r.eje.length > 3);
  const ocupados = [];
  const hojas = ramas.flatMap((r) => r.hojas);
  const evitar = [...(hojas.length < 30 ? hojas : []), ...flores];
  return ids.map((id) => {
    const a = azar(`${id}/${hasta}`);
    if (id === 'condor') return { id, x: n1(vista[0] + vista[2] * 0.86), y: n1(cima + 4 * talle), escala: n1(talle * 9) / 10, gira: 1 };
    if (id === 'carpintero') {
      const q = puntoEn(tronco.pts, 0.42);
      return { id, x: n1(q.x - q.g * 0.4), y: n1(q.y), escala: n1(talle * 9) / 10, gira: 1 };
    }
    let mejor = null;
    for (let i = 0; i < 14; i++) {
      const r = con[Math.floor(a() * con.length)];
      const q = r ? puntoEn(r.eje, 0.3 + 0.6 * a()) : puntoEn(tronco.pts, 1);
      // Se queda con el lugar más alejado de los demás, y mejor si la rama es tendida.
      const lejos = ocupados.reduce((m, o) => Math.min(m, Math.hypot(o.x - q.x, o.y - q.y) / talle), 90);
      // No tapa las flores ni, en un árbol joven, las pocas hojas.
      const libre = evitar.reduce((m, h) => Math.min(m, Math.hypot(h.x - q.x, h.y - 5 - q.y)), 16);
      const puntaje = 1.5 * lejos + 50 * Math.abs(Math.sin(q.a * RAD)) + 3 * libre;
      // Las patas van sobre el lomo de la rama, no en su centro.
      if (!mejor || puntaje > mejor.puntaje) mejor = { x: q.x, y: q.y - q.g * 0.35, puntaje };
    }
    ocupados.push(mejor);
    const vuela = id === 'colibri' || id === 'morfo';
    const gira = mejor.x > LIENZO.ancho / 2 ? 1 : -1;
    return { id, x: n1(mejor.x + (vuela ? gira * 14 * talle : 0)), y: n1(mejor.y - (vuela ? 7 * talle : 0)), escala: Math.round(talle * 105) / 100, gira };
  });
}

// ---------- Dibujo ----------

/** Siluetas de hoja: [ancho, comba]. La comba dobla el nervio y le quita rigidez. */
const FORMAS = [[0.5, 0.06], [0.46, -0.08], [0.54, 0], [0.4, 0.12], [0.44, -0.13]];
const mitad = (t, w, c, s) => `C${n1(s * t * w)} ${n1(-t * 0.2)} ${n1(t * (s * w * 0.78 + c * 0.6))} ${n1(-t * 0.74)} ${n1(c * t)} ${n1(-t)}`;
const vuelta = (t, w, c, s) => `C${n1(t * (s * w * 0.78 + c * 0.6))} ${n1(-t * 0.74)} ${n1(s * t * w)} ${n1(-t * 0.2)} 0 0`;
function dibujarHoja(h, nueva, elegida, detalle) {
  const [w, c] = FORMAS[h.forma];
  const t = h.tam;
  const nervio = `Q${n1(-c * t * 0.35)} ${n1(-t * 0.5)} `;
  // La mitad que da la espalda a la luz va en sombra: es lo que le da cuerpo.
  const s = 0.6 * Math.cos(h.giro * RAD) + 0.8 * Math.sin(h.giro * RAD) > 0 ? 1 : -1;
  return `<g transform="translate(${h.x} ${h.y}) rotate(${h.giro})"><g class="hoja t${h.tono}${nueva ? ' nueva' : ''}${elegida ? ' elegida' : ''}">`
    + `<path d="M0 0${mitad(t, w, c, 1)}${vuelta(t, w, c, -1)}"/><path class="umbra" d="M0 0${mitad(t, w, c, s)}${nervio}0 0"/>`
    + `${detalle ? `<path class="vena" d="M0 0${nervio}${n1(c * t)} ${n1(-t)}"/>` : ''}</g></g>`;
}
const dibujarCotiledon = ({ x, y, giro, tam: t, lado: l }) => `<g class="cotiledon" transform="translate(${x} ${y}) rotate(${giro})">`
  + `<path d="M0 0C${n1(t * 0.62)} ${n1(-t * 0.22)} ${n1(t * 0.56)} ${n1(-t)} 0 ${n1(-t)}S${n1(-t * 0.62)} ${n1(-t * 0.22)} 0 0"/>`
  + `<path class="umbra" d="M0 0C${n1(l * t * 0.62)} ${n1(-t * 0.22)} ${n1(l * t * 0.56)} ${n1(-t)} 0 ${n1(-t)}Z"/></g>`;
const PETALOS = [0, 72, 144, 216, 288]
  .map((g) => `<path d="M0 0C-2.700-1.600-2.500-4.700 0-4.900C2.500-4.700 2.700-1.600 0 0" transform="rotate(${g})"/>`).join('');

/**
 * SVG interior del árbol. No contiene ningún texto escrito por la persona,
 * así que es seguro insertarlo como HTML.
 */
export function dibujarArbol(modelo, { nueva = null, resaltar = null, elegida = null, noche = false, llegando = null, sinVisitas = false } = {}) {
  const apagada = (r) => (resaltar && resaltar !== r.id ? ' apagada' : '');
  const detalle = modelo.hojas < 90; // De cerca se ve el nervio; de lejos sería ruido.
  const follaje = (fondo) => modelo.ramas.map((r) => {
    // Los ramilletes iluminados quedan delante de los que están en sombra.
    const hojas = r.hojas.filter((h) => h.fondo === fondo).sort((a, b) => a.luz - b.luz);
    return hojas.length ? `<g class="follaje${apagada(r)}" style="--seco:${Math.round(r.seco * 100)}%">${hojas.map((h) => dibujarHoja(h, h.clave === nueva, h.clave === elegida, detalle)).join('')}</g>` : '';
  }).join('');
  const hondo = Math.round(modelo.vista[3] * 0.07);
  const verde = Math.round(modelo.verdor * 100);
  const tinte = (v) => ` style="--verdor:${Math.round(v * 100)}%"`;
  const { suelo, ancho } = LIENZO;
  const [cx, w, alza] = [ancho / 2, n1(modelo.vista[2] * 0.36), n1(modelo.vista[3] * 0.017)];
  const partes = [
    // Las raíces salen con el color del tronco y se apagan al hundirse. El id dice todo lo
    // que define el degradado: si se repite en la página, es exactamente el mismo.
    `<path class="tierra" d="M${cx - w} ${suelo + 1}C${cx - w / 2} ${suelo + 1} ${cx - w / 2} ${suelo - alza} ${cx} ${suelo - alza}S${cx + w / 2} ${suelo + 1} ${cx + w} ${suelo + 1}Z"/>`,
    `<defs><linearGradient id="raiz-hondo-${hondo}-${verde}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${LIENZO.suelo}" y2="${LIENZO.suelo + hondo}"><stop style="stop-color:color-mix(in oklab,var(--madera),var(--tallo) ${verde}%)"/><stop offset="1" style="stop-color:var(--raices)"/></linearGradient></defs>`,
    `<path class="raices" fill="url(#raiz-hondo-${hondo}-${verde})" d="${modelo.raices.join('')}"/>`,
    follaje(true),
    ...[...modelo.ramas].sort((a, b) => a.altura - b.altura).map((r) => `<g class="madera${apagada(r)}"${tinte(r.verdor)}><path d="${r.madera}"/><path class="umbra" d="${r.umbra}"/>${r.yema ? `<path class="yema" transform="translate(${r.yema.x} ${r.yema.y}) rotate(${r.yema.giro})" d="M0 1C-1.600-.2-1.300-2 0-3.600C1.300-2 1.600-.2 0 1Z"/>` : ''}</g>`),
    `<g class="madera"${tinte(modelo.verdor)}>${modelo.semilla.map(dibujarCotiledon).join('')}<path d="${modelo.tronco}"/><path class="umbra" d="${modelo.umbra}"/><path class="veta" d="${modelo.vetas}"/></g>`,
    follaje(false),
  ];
  partes.push(`<g class="flores${resaltar ? ' apagada' : ''}">${modelo.flores.map((f) =>
    `<g transform="translate(${f.x} ${f.y}) rotate(${f.giro}) scale(${f.tam})">${PETALOS}<circle r="1.3"/></g>`).join('')}</g>`);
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
