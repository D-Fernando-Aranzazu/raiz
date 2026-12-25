// Lo que se nota en tus datos: cuentas simples, sin inteligencia artificial.
// Cada observación tiene un mínimo de datos para no afirmar nada por casualidad.
import { aplica, clave, cumplido, diaFirme, faltasSeguidas, indexar } from './dominio.js';
import { diaSemana, diferencia, nombreDia, sumar } from './fechas.js';

// ---------- Cuánto llevas hecho de verdad ----------

const NUMEROS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, diez: 10 };
const NUMERO = String.raw`(\d{1,3}(?:\.\d{3})+(?!\d)|\d+(?:[.,]\d+)?|un|una|uno|dos|tres|cuatro|cinco|diez)`;
const FRASE = new RegExp(String.raw`^${NUMERO}(?:\s*(?:o|a|-|–)\s*${NUMERO})?\s*(?<=[\d\s])(?:sol[oa]\s+)?(\p{L}+)`, 'u');
const ABREVIADAS = new Set(['km', 'm', 'cm', 'ml', 'l', 'kg', 'g', 'kcal']);
const VAGAS = new Set(['poco', 'poca', 'rato', 'ratico', 'ratito', 'momento', 'buen', 'buena', 'gran', 'par', 'o', 'a', 'y', 'de']);
const aNumero = (t) => NUMEROS[t] ?? Number(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replaceAll('.', '') : t.replace(',', '.'));
/** "página", "páginas" y "flexión", "flexiones" comparten raíz: se suman juntas. */
const raizDe = (p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/s$/, '').replace(/e$/, '').replace(/z$/, 'c');
const plural = (p) => (/s$/.test(p) || ABREVIADAS.has(p) ? p : /ión$/.test(p) ? p.replace(/ión$/, 'iones') : /z$/.test(p) ? p.replace(/z$/, 'ces') : /[aeiouáéó]$/.test(p) ? `${p}s` : `${p}es`);

/**
 * Lee "10 páginas" → { n: 10, unidad: 'páginas', raiz: 'pagina' }. En "2 o 3 páginas"
 * toma la menor: se promete «al menos». Null si no empieza por una cantidad clara.
 */
export function leerCantidad(texto) {
  const m = String(texto ?? '').toLowerCase().trim().match(FRASE);
  if (!m || VAGAS.has(m[3])) return null;
  const n = aNumero(m[1]);
  if (/^(min|mins|minutos?)$/.test(m[3])) return { n, unidad: 'minuto', raiz: 'minuto' };
  if (/^(h|hrs?|horas?)$/.test(m[3])) return { n: n * 60, unidad: 'minuto', raiz: 'minuto' };
  return { n, unidad: m[3], raiz: ABREVIADAS.has(m[3]) ? m[3] : raizDe(m[3]) };
}

const enPalabras = ({ n, uno, varios }) => {
  if (uno === 'minuto' && n >= 120) return `${Math.floor(n / 60).toLocaleString('es')} horas`;
  const v = Math.floor(n);
  return `${v.toLocaleString('es')} ${v === 1 ? uno ?? varios : varios ?? plural(uno)}`;
};

/** Lo que hiciste ese día, con las palabras que tenía el plan entonces. */
export const loHecho = (habito, r) => r.hecho || (r.estado === 'completo' ? habito.completa : habito.minima);

/** Suma lo hecho en un hábito: "214 páginas", "3 flexiones y 12 horas". Null si no hay cantidades. */
export function totalDe(habito, registros) {
  const suma = new Map();
  // Se usan las palabras que escribió la persona, en singular o plural según el total.
  const formas = [habito.minima, habito.completa].map(leerCantidad);
  for (const r of registros) {
    if (r.habito !== habito.id || !cumplido(r)) continue;
    const q = leerCantidad(loHecho(habito, r));
    if (!q) continue;
    formas.push(q);
    suma.set(q.raiz, (suma.get(q.raiz) ?? 0) + q.n);
  }
  const forma = (raiz, varias) => formas.find((q) => q?.raiz === raiz && (q.unidad === 'minuto' ? !varias : (q.n > 1) === varias))?.unidad;
  const partes = [...suma].sort((x, y) => y[1] - x[1]).slice(0, 2)
    .map(([raiz, n]) => enPalabras({ n, uno: forma(raiz, false), varios: forma(raiz, true) }));
  return partes.length ? partes.join(' y ') : null;
}

// ---------- Observaciones ----------

/** Veces que volviste a un hábito después de pasar su plazo sin él. */
export function regresos(habitos, registros) {
  const indice = indexar(registros);
  let n = 0;
  for (const h of habitos) {
    const propias = registros.filter((r) => r.habito === h.id && cumplido(r)).sort((a, b) => a.fecha.localeCompare(b.fecha));
    for (let i = 1; i < propias.length; i++) {
      if (diferencia(propias[i - 1].fecha, propias[i].fecha) > h.umbral && faltasSeguidas(h, indice, propias[i].fecha) >= h.umbral) n++;
    }
  }
  return n;
}

/** La pareja de hábitos que más coincide en los últimos 90 días, o null. */
export function pareja(habitos, registros, hoy) {
  const indice = indexar(registros);
  const dias = Array.from({ length: 90 }, (_, i) => sumar(hoy, -1 - i));
  const hecho = (h, f) => cumplido(indice.get(clave(h.id, f)));
  let mejor = null;
  for (const a of habitos) {
    for (const b of habitos) {
      if (a === b) continue;
      const juntos = dias.filter((f) => aplica(a, f) && aplica(b, f));
      const con = juntos.filter((f) => hecho(a, f));
      const sin = juntos.filter((f) => !hecho(a, f));
      if (con.length < 8 || sin.length < 8) continue;
      const parte = (l) => l.filter((f) => hecho(b, f)).length / l.length;
      const salto = parte(con) - parte(sin);
      if (salto >= 0.2 && (!mejor || salto > mejor.salto)) mejor = { a, b, con: parte(con), sin: parte(sin), salto };
    }
  }
  return mejor;
}

const diez = (p) => Math.round(p * 10);

/** Todas las observaciones que los datos permiten sostener hoy. */
export function observaciones({ habitos, registros }, hoy, { conDia = true } = {}) {
  const lista = [];
  const hojas = registros.filter(cumplido);
  const activos = habitos.filter((h) => aplica(h, hoy) || h.creado < hoy);

  const vueltas = regresos(habitos, registros);
  if (vueltas >= 2) lista.push(`Has retomado un hábito ${vueltas} veces. Volver es lo que lo sostiene.`);

  const par = pareja(activos, registros, hoy);
  if (par) lista.push(`Los días que cumples ${par.a.nombre} también cumples ${par.b.nombre} en ${diez(par.con)} de cada 10. Cuando no, en ${diez(par.sin)}.`);

  const minimas = hojas.filter((r) => r.estado === 'minimo').length;
  if (minimas >= 10) lista.push(`${minimas} de tus ${hojas.length} hojas son mínimas. Sin esa versión no estarían en el árbol.`);

  const firme = conDia && diaFirme(habitos, registros, hoy);
  if (firme) lista.push(`El ${nombreDia(firme.dia)} es cuando más te rinde. Buen día para lo que más te cuesta.`);

  for (const h of habitos) {
    const propias = hojas.filter((r) => r.habito === h.id);
    const total = propias.length >= 10 && totalDe(h, propias);
    if (total) lista.push(`${h.nombre}: al menos ${total} desde que empezaste.`);
  }

  const inicio = habitos.reduce((m, h) => (h.creado < m ? h.creado : m), hoy);
  const dias = diferencia(inicio, hoy);
  if (dias >= 30 && hojas.length) {
    const vivos = new Set(hojas.map((r) => r.fecha).filter((f) => f < hoy)).size;
    lista.push(`Hace ${dias} días plantaste la primera rama. En ${vivos} de ellos hiciste algo por ti.`);
  }
  return lista;
}

const giro = (hoy, n) => (n ? Math.abs(diferencia('2020-01-01', hoy)) % n : 0);
/** Una observación distinta cada día. */
export const observacionDelDia = (datos, hoy) => {
  const l = observaciones(datos, hoy);
  return l[giro(hoy, l.length)] ?? null;
};

// ---------- La línea del día ----------

const PREGUNTAS = [
  '¿Qué quieres recordar de hoy?', '¿Qué te hizo reír?', '¿Qué aprendiste, aunque sea pequeño?', '¿Con quién hablaste de verdad?',
  '¿Qué te salió mejor de lo que esperabas?', '¿Qué viste hoy que no habías notado?', '¿Qué harías igual mañana?', '¿Qué fue difícil y ya pasó?',
  '¿A quién le darías las gracias?', '¿Qué te dio curiosidad?', '¿Qué comiste rico?', '¿Qué hiciste por alguien?', '¿Qué canción iba con este día?',
  '¿En qué momento tuviste calma?', '¿Qué le contarías de hoy a tus sobrinos?', '¿Qué dejaste para mañana sin culpa?', '¿Qué te sorprendió?',
  '¿Qué palabra nueva oíste, en cualquier idioma?', '¿Qué parte del día fue solo tuya?',
];
export const preguntaDelDia = (hoy) => PREGUNTAS[giro(hoy, PREGUNTAS.length)];
