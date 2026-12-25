// Reglas de Raíz. Funciones puras: no tocan pantalla ni base de datos,
// por eso se pueden probar con `npm test`.
import { diaDe, diaSemana, diferencia, esFecha, lunesDe, sumar } from './fechas.js';

export const ESTADOS = ['completo', 'minimo', 'no'];
/** Cuánto hace crecer cada estado. "No hoy" no da hojas, pero sí alimenta las raíces. */
export const PUNTOS = { completo: 2.5, minimo: 1, no: 0 };
export const VERSION_DATOS = 1;

export const clave = (habitoId, fecha) => `${habitoId}|${fecha}`;
export const indexar = (registros) => new Map(registros.map((r) => [clave(r.habito, r.fecha), r]));
export const cumplido = (r) => r?.estado === 'completo' || r?.estado === 'minimo';

// ---------- El plan "Si... entonces..." ----------

const recortar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const sinPunto = (t) => t.replace(/[\s.,;]+$/, '');

/** Quita el "Si" o "entonces" repetido: la frase ya los trae puestos. */
export const limpiarSi = (t) => sinPunto(recortar(t).replace(/^si\s+/i, ''));
export const limpiarEntonces = (t) => sinPunto(recortar(t).replace(/^(,\s*)?entonces\s+/i, ''));
export const frasePlan = (h) => (h.si && h.entonces ? `Si ${h.si}, entonces ${h.entonces}.` : 'Todavía no tiene plan.');

/** Una hora fija es mala señal cuando el horario cambia por turnos. */
export const pareceHora = (t) =>
  /\b(a|desde) las? \d|\b\d{1,2}:\d{2}\b|\b\d{1,2} ?(a\.? ?m|p\.? ?m)\b/i.test(String(t ?? ''));

/** Revisa el formulario. Devuelve { errores, valores }; errores vacío = se puede guardar. */
export function validarPlan(b) {
  const valores = {
    nombre: recortar(b.nombre),
    si: limpiarSi(b.si),
    entonces: limpiarEntonces(b.entonces),
    minima: sinPunto(recortar(b.minima)),
    completa: sinPunto(recortar(b.completa)),
    porque: recortar(b.porque),
    dias: Array.isArray(b.dias) ? [...new Set(b.dias)].sort() : null,
    umbral: Array.isArray(b.dias) ? 2 : Number(b.umbral) || 2,
  };
  const errores = {};
  if (!valores.nombre) errores.nombre = 'Ponle un nombre corto, como «Leer».';
  if (!valores.si) errores.si = 'Falta la señal: ¿qué pasa justo antes?';
  if (!valores.entonces) errores.entonces = 'Falta la acción: ¿qué haces en ese momento?';
  if (!valores.minima) errores.minima = 'Escribe la versión para un día malo.';
  if (!valores.completa) errores.completa = 'Escribe la versión para un día normal.';
  if (valores.dias && valores.dias.length === 0) errores.dias = 'Elige al menos un día, o «Cuando pueda».';
  return { errores, valores };
}

export function crearHabito(valores, { id, hoy, ranura }) {
  const { dias, ...resto } = valores;
  return { id, ...resto, creado: hoy, ranura, horarios: [{ desde: hoy, dias }], pausas: [] };
}

/** Cambiar los días solo rige desde hoy: no convierte el pasado en faltas. */
export function editarHabito(h, valores, hoy) {
  const { dias, ...resto } = valores;
  const horarios = h.horarios.filter((x) => x.desde < hoy);
  const vigente = horarios.at(-1);
  if (!vigente || JSON.stringify(vigente.dias) !== JSON.stringify(dias)) {
    horarios.push({ desde: horarios.length ? hoy : h.creado, dias });
  }
  return { ...h, ...resto, horarios };
}

export const diasEn = (h, fecha) =>
  (h.horarios.findLast((x) => x.desde <= fecha) ?? h.horarios[0]).dias;
export const esFlexible = (h, fecha) => diasEn(h, fecha) === null;

/** De vez en cuando: sin días fijos y con un plazo largo. Que un día no salga no es una falta. */
export const esOcasional = (h, fecha) => esFlexible(h, fecha) && h.umbral > 2;

export const enPausa = (h, fecha) =>
  h.pausas.some((p) => p.desde <= fecha && (p.hasta === null || fecha < p.hasta));
export const pausar = (h, hoy) => ({ ...h, pausas: [...h.pausas, { desde: hoy, hasta: null }] });
export const reanudar = (h, hoy) => ({
  ...h,
  pausas: h.pausas
    .map((p) => (p.hasta === null ? { ...p, hasta: hoy } : p))
    .filter((p) => p.hasta === null || p.desde < p.hasta),
});

export const existe = (h, fecha) => h.creado <= fecha && !enPausa(h, fecha);

/** ¿El hábito está previsto para ese día? Los de "cuando pueda" caben siempre. */
export function aplica(h, fecha) {
  if (!existe(h, fecha)) return false;
  const dias = diasEn(h, fecha);
  return dias === null || dias.includes(diaSemana(fecha));
}

// ---------- Nunca dos seguidos ----------

/** Días previstos seguidos sin cumplir, contando desde ayer hacia atrás. */
export function faltasSeguidas(h, indice, hoy, tope = 60) {
  let faltas = 0;
  for (let f = sumar(hoy, -1); f >= h.creado && faltas < tope; f = sumar(f, -1)) {
    if (cumplido(indice.get(clave(h.id, f)))) break; // Cumplir un día no previsto también cuenta.
    if (aplica(h, f)) faltas++;
  }
  return faltas;
}

/** El único aviso de la app. Calla si hoy no toca o si hoy ya respondiste. */
export function aviso(h, indice, hoy) {
  if (!aplica(h, hoy) || indice.has(clave(h.id, hoy))) return null;
  const dias = faltasSeguidas(h, indice, hoy);
  if (dias < h.umbral) return null;
  let falto = sumar(hoy, -1); // El último día en que tocaba: ayer, o el domingo pasado.
  while (!aplica(h, falto)) falto = sumar(falto, -1);
  return { habito: h, dias, falto, corridos: aplica(h, sumar(hoy, -1)) && aplica(h, sumar(hoy, -2)) };
}

export function textoAviso({ habito, dias, corridos = true }) {
  // «Van dos días» solo si fueron dos días seguidos; un hábito de domingos lleva dos semanas.
  const inicio = dias !== 2 ? `Hace días no pasas por ${habito.nombre}.`
    : corridos ? `Van dos días sin ${habito.nombre}.` : `Las dos últimas veces no salió ${habito.nombre}.`;
  return habito.minima ? `${inicio} Hoy basta con: ${habito.minima}.` : inicio;
}

/**
 * Primera fecha en que cada hábito merecería un aviso si no se registra nada más.
 * Se guarda para que el service worker avise sin repetir estas reglas.
 */
export function proximosAvisos(habitos, indice, hoy) {
  const lista = [];
  const ultimo = new Map(); // Último día cumplido de cada hábito.
  for (const r of indice.values()) if (cumplido(r) && !(ultimo.get(r.habito) > r.fecha)) ultimo.set(r.habito, r.fecha);
  for (const h of habitos) {
    for (let i = 0; i <= 21; i++) {
      const fecha = sumar(hoy, i);
      const a = aviso(h, indice, fecha);
      if (a) {
        // `ausencia` identifica el abandono, no el día: así se avisa una vez y no a diario.
        lista.push({ habito: h.id, fecha, ausencia: ultimo.get(h.id) ?? h.creado, texto: textoAviso(a) });
        break;
      }
    }
  }
  return lista;
}

// ---------- Hojas secas ----------

/**
 * De 0 (verde) a 0,75 (seca). Empieza después del segundo día de abandono, sube
 * despacio y baja rápido al volver. "No hoy" no seca: registrar nunca castiga.
 */
export function sequedad(h, indice, hasta) {
  let seco = 0;
  let faltas = 0;
  for (let f = h.creado; f <= hasta; f = sumar(f, 1)) {
    const r = indice.get(clave(h.id, f));
    if (cumplido(r)) {
      faltas = 0;
      seco = Math.max(0, seco - (r.estado === 'completo' ? 0.35 : 0.25));
    } else if (!r && f < hasta && aplica(h, f)) {
      faltas++;
      if (faltas > h.umbral) seco = Math.min(0.75, seco + 0.08);
    }
  }
  return Math.round(seco * 100) / 100;
}

export function estadoRama(seco) {
  if (seco === 0) return 'verde';
  return seco < 0.4 ? 'algo seca' : 'seca, esperando';
}

// ---------- Patrones ----------

/** Promedio de hábitos cumplidos por día de la semana, en las últimas `semanas` completas. */
export function promedioPorDia(registros, hoy, semanas = 8) {
  const fin = lunesDe(hoy); // La semana en curso no entra: está incompleta.
  const primera = registros.reduce((m, r) => (r.fecha < m ? r.fecha : m), hoy);
  let inicio = sumar(fin, -7 * semanas);
  // Si se empezó a mitad de semana, esa no cuenta: sus primeros días no son faltas.
  if (primera > inicio) inicio = primera === lunesDe(primera) ? primera : sumar(lunesDe(primera), 7);
  const total = Math.round(diferencia(inicio, fin) / 7);
  if (total < 2) return null;
  const cuenta = Array(7).fill(0);
  for (const r of registros) {
    if (cumplido(r) && r.fecha >= inicio && r.fecha < fin) cuenta[diaSemana(r.fecha)]++;
  }
  return { semanas: total, promedios: cuenta.map((n) => n / total) };
}

/**
 * El día de la semana que de verdad se destaca, o null. Con turnos que cambian casi
 * nunca lo hay, y una diferencia pequeña es azar: se exigen cuatro semanas y tres
 * desviaciones. Solo cuentan los hábitos que caben cualquier día.
 */
export function diaFirme(habitos, registros, hoy) {
  const diarios = new Set(habitos.filter((h) => existe(h, hoy) && (diasEn(h, hoy)?.length ?? 7) === 7).map((h) => h.id));
  const p = promedioPorDia(registros.filter((r) => diarios.has(r.habito)), hoy);
  if (!p || p.semanas < 4) return null;
  const media = p.promedios.reduce((s, x) => s + x, 0) / 7;
  const parte = media / diarios.size;
  const max = Math.max(...p.promedios);
  const margen = Math.max(0.2, 3 * Math.sqrt((diarios.size * parte * (1 - parte)) / p.semanas));
  return max - media >= margen ? { ...p, dia: p.promedios.indexOf(max) } : null;
}

/**
 * Cierra una ausencia sin faltas: pausa cada hábito activo desde el día siguiente a
 * su última hoja hasta hoy. Devuelve solo los que cambian.
 */
export function estuveFuera(habitos, indice, hoy) {
  return habitos.filter((h) => existe(h, hoy)).map((h) => {
    let f = sumar(hoy, -1);
    while (f >= h.creado && !cumplido(indice.get(clave(h.id, f)))) f = sumar(f, -1);
    const desde = f < h.creado ? h.creado : sumar(f, 1);
    return desde < hoy ? { ...h, pausas: [...h.pausas, { desde, hasta: hoy }] } : null;
  }).filter(Boolean);
}

/** Días previstos y cumplidos de un hábito entre dos fechas (ambas incluidas). */
export function cumplimiento(h, indice, desde, hasta) {
  let previstos = 0;
  let cumplidos = 0;
  for (let f = desde > h.creado ? desde : h.creado; f <= hasta; f = sumar(f, 1)) {
    const hecho = cumplido(indice.get(clave(h.id, f)));
    if (hecho) cumplidos++;
    if (hecho || aplica(h, f)) previstos++;
  }
  return { previstos, cumplidos };
}

/** Compara las últimas 4 semanas con las 4 anteriores. Primero, los que más se cayeron. */
export function tendencias(habitos, indice, hoy) {
  const ayer = sumar(hoy, -1);
  return habitos
    .filter((h) => existe(h, hoy))
    .map((h) => {
      const ahora = cumplimiento(h, indice, sumar(hoy, -28), ayer);
      const antes = cumplimiento(h, indice, sumar(hoy, -56), sumar(hoy, -29));
      // De un hábito ocasional no se espera un día tras otro, sino una vez por plazo.
      const ocasional = esOcasional(h, hoy);
      const parte = (c) => (c.previstos ? (c.cumplidos * (ocasional ? h.umbral : 1)) / c.previstos : 0);
      const comparable = antes.previstos >= 4 && ahora.previstos >= 4;
      // Con tan pocos días, uno más o uno menos es azar: hacen falta dos.
      const claro = !ocasional || Math.abs(ahora.cumplidos - (antes.cumplidos * ahora.previstos) / antes.previstos) >= 2;
      const cambio = comparable && claro ? parte(ahora) - parte(antes) : 0;
      const rumbo = !comparable ? 'nuevo' : cambio <= -0.15 ? 'cae' : cambio >= 0.15 ? 'sube' : 'igual';
      return { habito: h, ahora, antes, cambio, rumbo };
    })
    .sort((a, b) => a.cambio - b.cambio);
}

/** Resumen de un día para el calendario. Lo ocasional suma si se hizo y no resta si no. */
export function resumenDia(habitos, indice, fecha) {
  let previstos = 0;
  let cumplidos = 0;
  let registrados = 0;
  for (const h of habitos) {
    const r = indice.get(clave(h.id, fecha));
    if (r) registrados++;
    if (cumplido(r)) cumplidos++;
    if (cumplido(r) || (!esOcasional(h, fecha) && (r || aplica(h, fecha)))) previstos++;
  }
  return { previstos, cumplidos, registrados };
}

// ---------- Domingo, recuerdos y respaldo ----------

/**
 * Semana (su lunes) cuya revisión está pendiente, o null. Se ofrece el domingo y,
 * si ese día hubo turno, también lunes y martes. Después se deja pasar.
 */
export function revisionPendiente(revisiones, registros, hoy) {
  const dia = diaSemana(hoy);
  if (![0, 1, 2].includes(dia)) return null;
  const semana = dia === 0 ? lunesDe(hoy) : sumar(lunesDe(hoy), -7);
  if (revisiones.some((r) => r.semana === semana)) return null;
  const fin = sumar(semana, 6);
  return registros.some((r) => r.fecha >= semana && r.fecha <= fin) ? semana : null;
}

/** Semana que se revisa al entrar a la pantalla en cualquier otro día. */
export const semanaARevisar = (revisiones, registros, hoy) =>
  revisionPendiente(revisiones, registros, hoy) ?? lunesDe(hoy);

/** Lo que decidiste ajustar en la última revisión, vigente una semana y media. */
export function ajusteVigente(revisiones, hoy) {
  const ultima = [...revisiones].sort((a, b) => a.semana.localeCompare(b.semana)).at(-1);
  if (!ultima?.ajuste) return null;
  return diferencia(sumar(ultima.semana, 6), hoy) <= 9 ? ultima : null;
}

/**
 * Algo tuyo para releer: una nota de un día cumplido o una línea del día.
 * Primero las de fechas redondas; si no, una distinta cada día.
 */
export function recuerdo(registros, hoy, lineas = []) {
  const conNota = [
    ...registros.filter((r) => r.nota && cumplido(r)),
    ...lineas.filter((l) => l.texto).map((l) => ({ fecha: l.fecha, nota: l.texto, habito: null })),
  ]
    .filter((r) => diferencia(r.fecha, hoy) >= 7)
    .sort((a, b) => clave(a.fecha, a.habito ?? '').localeCompare(clave(b.fecha, b.habito ?? '')));
  if (!conNota.length) return null;
  for (const n of [365, 180, 90, 30, 7]) {
    const exacta = conNota.find((r) => diferencia(r.fecha, hoy) === n);
    if (exacta) return exacta;
  }
  return conNota[Math.abs(diferencia('2020-01-01', hoy)) % conNota.length];
}

/** ¿Toca recordar el respaldo? Una semana después del último, o del primer registro. */
export function tocaRespaldo({ ultimoRespaldo, posponerRespaldo }, registros, hoy) {
  if (!registros.length || (posponerRespaldo && hoy < posponerRespaldo)) return false;
  const base = ultimoRespaldo ?? registros.reduce((m, r) => (r.fecha < m ? r.fecha : m), hoy);
  return diferencia(base, hoy) >= 7;
}

// ---------- Exportar e importar ----------

export const armarCopia = ({ habitos, registros, revisiones, lineas = [] }, exportado) =>
  ({ app: 'raiz', version: VERSION_DATOS, exportado, habitos, registros, revisiones, lineas });

const texto = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const numero = (v, porDefecto = 0) => (Number.isFinite(v) ? v : porDefecto);
const listaDias = (v) =>
  (Array.isArray(v) ? [...new Set(v.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : null);

/** Lee una copia. Reconstruye cada dato campo por campo y falla con un mensaje claro. */
export function leerCopia(json) {
  let c;
  try {
    c = JSON.parse(json);
  } catch {
    throw new Error('El archivo no es un JSON válido. Elige una copia guardada desde Raíz.');
  }
  if (c?.app !== 'raiz' || !Array.isArray(c.habitos) || !Array.isArray(c.registros)) {
    throw new Error('Ese archivo no es una copia de Raíz.');
  }
  if (!(c.version <= VERSION_DATOS)) {
    throw new Error('La copia es de una versión más nueva. Actualiza la app y vuelve a intentar.');
  }
  const habitos = c.habitos.map((h, i) => {
    if (!h || !texto(h.id) || !texto(h.nombre) || !esFecha(h.creado)) {
      throw new Error(`El hábito número ${i + 1} de la copia está dañado. No se cambió nada.`);
    }
    const horarios = (Array.isArray(h.horarios) ? h.horarios : [])
      .filter((x) => esFecha(x?.desde))
      .map((x) => ({ desde: x.desde, dias: listaDias(x.dias) }));
    return {
      id: texto(h.id, 100), nombre: texto(h.nombre, 200), si: texto(h.si), entonces: texto(h.entonces),
      minima: texto(h.minima), completa: texto(h.completa), porque: texto(h.porque), umbral: Math.max(2, numero(h.umbral, 2)),
      creado: h.creado, ranura: Math.max(0, Math.trunc(numero(h.ranura, i))),
      horarios: horarios.length ? horarios : [{ desde: h.creado, dias: null }],
      pausas: (Array.isArray(h.pausas) ? h.pausas : [])
        .filter((p) => esFecha(p?.desde))
        .map((p) => ({ desde: p.desde, hasta: esFecha(p.hasta) ? p.hasta : null })),
      editado: numero(h.editado),
    };
  });
  const ids = new Set(habitos.map((h) => h.id));
  const registros = c.registros
    .filter((r) => ids.has(r?.habito) && esFecha(r.fecha) && ESTADOS.includes(r.estado))
    .map((r) => ({
      clave: clave(r.habito, r.fecha), habito: r.habito, fecha: r.fecha, estado: r.estado,
      nota: texto(r.nota), hecho: texto(r.hecho, 200), editado: numero(r.editado),
    }));
  const revisiones = (Array.isArray(c.revisiones) ? c.revisiones : [])
    .filter((r) => esFecha(r?.semana))
    .map((r) => ({
      semana: lunesDe(r.semana), funciono: texto(r.funciono), noFunciono: texto(r.noFunciono),
      ajuste: texto(r.ajuste), editado: numero(r.editado),
    }));
  // Las copias de la versión 1 no traen líneas del día.
  const lineas = (Array.isArray(c.lineas) ? c.lineas : [])
    .filter((l) => esFecha(l?.fecha) && texto(l.texto))
    .map((l) => ({ fecha: l.fecha, texto: texto(l.texto, 500), editado: numero(l.editado) }));
  return {
    habitos,
    registros: [...indexar(registros).values()],
    revisiones: [...new Map(revisiones.map((r) => [r.semana, r])).values()],
    lineas: [...new Map(lineas.map((l) => [l.fecha, l])).values()],
    omitidos: c.registros.length - registros.length,
  };
}

/** Día en que se guardó una copia ya leída, o null si no lo dice. */
export function diaDeCopia(json) {
  const { exportado } = JSON.parse(json);
  return Number.isNaN(Date.parse(exportado)) ? null : diaDe(new Date(exportado));
}

/** Une dos conjuntos de datos. Si chocan, gana lo editado más tarde. */
export function combinar(actual, copia) {
  const unir = (a, b, llave) => {
    const m = new Map(a.map((x) => [x[llave], x]));
    for (const x of b) {
      const previo = m.get(x[llave]);
      if (!previo || numero(x.editado) > numero(previo.editado)) m.set(x[llave], x);
    }
    return [...m.values()];
  };
  // Dos hábitos distintos no pueden ocupar la misma rama.
  const habitos = unir(actual.habitos, copia.habitos, 'id');
  const usadas = new Set();
  for (const [i, h] of habitos.entries()) {
    let ranura = h.ranura;
    while (usadas.has(ranura)) ranura++;
    usadas.add(ranura);
    if (ranura !== h.ranura) habitos[i] = { ...h, ranura };
  }
  return {
    habitos,
    registros: unir(actual.registros, copia.registros, 'clave'),
    revisiones: unir(actual.revisiones, copia.revisiones, 'semana'),
    lineas: unir(actual.lineas ?? [], copia.lineas ?? [], 'fecha'),
  };
}

export const ranuraLibre = (habitos) => habitos.reduce((m, h) => Math.max(m, h.ranura + 1), 0);
