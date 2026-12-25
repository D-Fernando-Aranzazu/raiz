// La copia que va a la carpeta: un solo archivo que una persona, o una IA, entiende al abrirlo.
// Cada día trae el nombre del hábito y la respuesta en palabras. Raíz ignora esos agregados
// al importar, así que el mismo archivo sirve para recuperar todo.
import { armarCopia, clave, cumplido, diasEn, enPausa, frasePlan } from './dominio.js';
import { diaDe, fechaLarga, nombreDia, rangoSemana, SEMANA, sumar } from './fechas.js';
import { loHecho } from './miradas.js';

const dos = (n) => String(n).padStart(2, '0');
const conAnio = (fecha) => fechaLarga(fecha, { anio: true });
const enLista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
export const horaDe = (d) => `${d.getHours()}:${dos(d.getMinutes())}`;

function cuando(dias) {
  if (dias === null) return 'cuando pueda';
  return dias.length === 7 ? 'todos los días' : enLista(SEMANA.filter((d) => dias.includes(d)).map(nombreDia));
}

function respuesta(habito, r) {
  if (!cumplido(r)) return 'No hoy';
  return `${r.estado === 'completo' ? 'Completo' : 'Mínimo'}: ${loHecho(habito, r)}`;
}

const leeme = (corte) => [
  'Copia de Raíz, una app personal de hábitos.',
  '«habitos» trae cada plan, con su versión mínima (para un día malo) y completa.',
  '«registros» trae un renglón por hábito y día marcado. La mínima cuenta como cumplido. «No hoy» es una respuesta, no una falta. Si un día no aparece, no se marcó nada.',
  '«lineas» es un diario de una frase por día. «revisiones» son las preguntas del domingo.',
  `El día termina ${corte === 0 ? 'a medianoche' : `${corte === 1 ? 'a la' : 'a las'} ${corte} a. m.`}: lo marcado antes de esa hora cuenta para el día anterior.`,
  'Esta copia solo sale: lo que cambies aquí no vuelve a la app, y Raíz la reemplaza con cada cambio.',
];

const porFecha = (campo) => (a, b) => a[campo].localeCompare(b[campo]);
/** Listas largas: un elemento por renglón. */
const POR_RENGLON = new Set(['lineas', 'registros']);
const enTexto = (k, v) => (POR_RENGLON.has(k) && v.length ? `[\n${v.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`
  : JSON.stringify(v, null, 2).replaceAll('\n', '\n  '));

/** `datos` trae habitos, registros, lineas, revisiones, borradores y corte. */
export function copiaLegible(datos, dispositivo, ahora = new Date()) {
  const { app, version, exportado, habitos, registros, lineas, revisiones } = armarCopia(datos, ahora.toISOString());
  const hoy = diaDe(ahora, datos.corte);
  const deId = new Map(habitos.map((h) => [h.id, h]));
  const semana = (r) => ({ dias: `${rangoSemana(r.semana)} de ${sumar(r.semana, 6).slice(0, 4)}`, ...r });
  const copia = {
    app, version, leeme: leeme(datos.corte),
    actualizada: `${conAnio(diaDe(ahora))}, ${horaDe(ahora)}`, exportado, dispositivo,
    habitos: habitos.map((h) => ({ nombre: h.nombre, plan: frasePlan(h), cuando: cuando(diasEn(h, hoy)), enPausa: enPausa(h, hoy), ...h })),
    revisiones: [...revisiones].sort(porFecha('semana')).map(semana),
    revisionesAMedias: Object.values(datos.borradores ?? {}).sort(porFecha('semana')).map(semana),
    lineas: [...lineas].sort(porFecha('fecha')).map((l) => ({ dia: conAnio(l.fecha), ...l })),
    registros: [...registros].sort((a, b) => clave(a.fecha, a.habito).localeCompare(clave(b.fecha, b.habito))).map((r) => {
      const h = deId.get(r.habito);
      return { dia: conAnio(r.fecha), nombre: h?.nombre ?? '', respuesta: h ? respuesta(h, r) : r.estado, nota: r.nota, ...r };
    }),
  };
  return `{\n${Object.entries(copia).map(([k, v]) => `  ${JSON.stringify(k)}: ${enTexto(k, v)}`).join(',\n')}\n}\n`;
}

/** De qué aparato es una copia. Null si está vacía, cortada o no es JSON. */
export function duenoDe(texto) {
  try { return JSON.parse(texto)?.dispositivo ?? 'desconocido'; } catch { return null; }
}
