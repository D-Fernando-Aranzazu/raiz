// Fechas como texto 'AAAA-MM-DD'. Toda la aritmética se hace en UTC para que
// los cambios de hora o de zona nunca muevan un registro de día.

const MS_DIA = 86400000;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Orden de la semana para mostrar: lunes primero. Los números son los de JS (0 = domingo). */
export const SEMANA = [1, 2, 3, 4, 5, 6, 0];
export const nombreDia = (n) => DIAS[n];
export const inicialDia = (n) => ['D', 'L', 'M', 'X', 'J', 'V', 'S'][n];

const aMs = (fecha) => Date.parse(`${fecha}T00:00:00Z`);
const dos = (n) => String(n).padStart(2, '0');

export function esFecha(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const ms = aMs(texto);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === texto;
}

/**
 * Día "vivido" al que pertenece un instante. Con corte = 3, la 1 a. m. del
 * miércoles todavía es martes: útil cuando se sale tarde de un turno.
 */
export function diaDe(ahora, corte = 0) {
  const d = new Date(ahora.getTime());
  d.setHours(d.getHours() - corte);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export const sumar = (fecha, dias) => new Date(aMs(fecha) + dias * MS_DIA).toISOString().slice(0, 10);
export const diferencia = (desde, hasta) => Math.round((aMs(hasta) - aMs(desde)) / MS_DIA);
export const diaSemana = (fecha) => new Date(aMs(fecha)).getUTCDay();

/** Lunes de la semana a la que pertenece la fecha. */
export const lunesDe = (fecha) => sumar(fecha, -((diaSemana(fecha) + 6) % 7));
export const semanaDe = (fecha) => {
  const lunes = lunesDe(fecha);
  return Array.from({ length: 7 }, (_, i) => sumar(lunes, i));
};

/** Todas las fechas del mes ('AAAA-MM'). */
export function diasDelMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${dos(i + 1)}`);
}

export function moverMes(mes, pasos) {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 + pasos, 1)).toISOString().slice(0, 7);
}

export function fechaLarga(fecha, { anio = false } = {}) {
  const [a, m, d] = fecha.split('-').map(Number);
  return `${DIAS[diaSemana(fecha)]} ${d} de ${MESES[m - 1]}${anio ? ` de ${a}` : ''}`;
}
export function fechaCorta(fecha) {
  const [, m, d] = fecha.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
/** "14 al 20 de diciembre", o con los dos meses si la semana los cruza. */
export function rangoSemana(lunes) {
  const domingo = sumar(lunes, 6);
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7);
  return `${mismoMes ? Number(lunes.slice(8)) : fechaCorta(lunes)} al ${fechaCorta(domingo)}`;
}
export function nombreMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/** "hoy", "ayer" o la fecha escrita. */
export function relativa(fecha, hoy) {
  const n = diferencia(fecha, hoy);
  if (n === 0) return 'hoy';
  if (n === 1) return 'ayer';
  return fechaLarga(fecha, { anio: fecha.slice(0, 4) !== hoy.slice(0, 4) });
}
