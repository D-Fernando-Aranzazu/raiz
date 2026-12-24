// Los visitantes del árbol. Cada uno llega por algo que hiciste de verdad, y casi
// ninguno premia la perfección: premian empezar, volver, ser honesto y seguir.
// Se calculan a partir de los registros, así que no hay nada que se pueda perder.
import { aplica, cumplido, faltasSeguidas, indexar } from './dominio.js';
import { diaDe, diferencia, lunesDe, sumar } from './fechas.js';

export const VISITANTES = [
  { id: 'copeton', nombre: 'Copetón', cientifico: 'Zonotrichia capensis', pista: 'Llega con la primera hoja.', motivo: 'Llegó con tu primera hoja.', dato: 'Vive en jardines y parques de tierra fría. Le basta una rama para quedarse.' },
  { id: 'azulejo', nombre: 'Azulejo', cientifico: 'Thraupis episcopus', pista: 'Casi siempre anda en pareja.', motivo: 'Llegó el día en que cumpliste dos hábitos.', dato: 'Casi siempre se le ve en pareja, buscando fruta.' },
  { id: 'mirla', nombre: 'Mirla', cientifico: 'Turdus fuscater', pista: 'Se acostumbra a quien aparece seguido.', motivo: 'Llegó cuando completaste siete días registrados.', dato: 'Empieza a cantar cuando todavía está oscuro.' },
  { id: 'colibri', nombre: 'Colibrí', cientifico: 'Familia Trochilidae', pista: 'Sabe que lo pequeño también cuenta.', motivo: 'Llegó con tu décima versión mínima.', dato: 'Es diminuto y puede volar hacia atrás. Lo pequeño también llega.' },
  { id: 'barranquero', nombre: 'Barranquero', cientifico: 'Momotus aequatorialis', pista: 'Aparece cuando alguien vuelve.', motivo: 'Llegó el día en que volviste a un hábito que llevaba días solo.', dato: 'Mueve la cola de un lado a otro, como un péndulo: se va y vuelve.' },
  { id: 'morfo', nombre: 'Mariposa morfo', cientifico: 'Género Morpho', pista: 'Le gusta la gente que se dice la verdad.', motivo: 'Llegó con tu quinto «No hoy» explicado.', dato: 'Con las alas cerradas es parda. El azul solo se ve cuando las abre.' },
  { id: 'currucutu', nombre: 'Currucutú', cientifico: 'Megascops choliba', pista: 'De noche escucha a quien escribe.', motivo: 'Llegó cuando habías escrito cinco líneas del día.', dato: 'Es un búho pequeño. Su nombre es su canto.' },
  { id: 'toche', nombre: 'Toche', cientifico: 'Icterus chrysater', pista: 'Teje despacio y revisa lo tejido.', motivo: 'Llegó con tu tercera revisión semanal.', dato: 'Los de su familia tejen nidos colgantes, fibra por fibra.' },
  { id: 'tucaneta', nombre: 'Tucancito esmeralda', cientifico: 'Aulacorhynchus albivitta', pista: 'Busca una rama que ya aguante peso.', motivo: 'Llegó cuando una de tus ramas alcanzó cincuenta hojas.', dato: 'Es verde como las hojas donde se esconde.' },
  { id: 'carpintero', nombre: 'Carpintero bellotero', cientifico: 'Melanerpes formicivorus', pista: 'Guarda de a una, hasta tener muchas.', motivo: 'Llegó con tu hoja número cien.', dato: 'Guarda bellotas en huecos del tronco, una por una.' },
  { id: 'gallito', nombre: 'Gallito de roca', cientifico: 'Rupicola peruvianus', pista: 'Baila donde se reúnen todos.', motivo: 'Llegó la semana en que todas tus ramas, tres o más, tuvieron hoja nueva.', dato: 'Los machos se reúnen a bailar en el mismo lugar del bosque.' },
  { id: 'condor', nombre: 'Cóndor de los Andes', cientifico: 'Vultur gryphus', pista: 'Pasa por donde hay un año de historia.', motivo: 'Llegó cuando completaste 365 días registrados.', dato: 'Puede planear durante horas casi sin mover las alas.' },
];

/** Fecha de llegada de cada visitante: Map(id → 'AAAA-MM-DD'). */
export function llegadas({ habitos, registros, revisiones, lineas = [] }) {
  const indice = indexar(registros);
  const orden = [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const hojas = orden.filter(cumplido);
  const r = new Map();
  const llega = (id, fecha) => { if (fecha && (!r.has(id) || fecha < r.get(id))) r.set(id, fecha); };

  llega('copeton', hojas[0]?.fecha);
  llega('azulejo', hojas.find((x, i) => i > 0 && hojas[i - 1].fecha === x.fecha)?.fecha);
  llega('mirla', [...new Set(orden.map((x) => x.fecha))][6]);
  llega('condor', [...new Set(orden.map((x) => x.fecha))][364]);
  llega('colibri', orden.filter((x) => x.estado === 'minimo')[9]?.fecha);
  llega('morfo', orden.filter((x) => x.estado === 'no' && x.nota)[4]?.fecha);
  llega('carpintero', hojas[99]?.fecha);
  llega('currucutu', lineas.filter((x) => x.texto).map((x) => x.fecha).sort()[4]);
  // Llega el día en que se guardó; si se editó después, el domingo de esa semana.
  const tercera = [...revisiones].sort((a, b) => a.semana.localeCompare(b.semana))[2];
  if (tercera) {
    const domingo = sumar(tercera.semana, 6);
    const guardada = diaDe(new Date(tercera.editado ?? 0));
    llega('toche', guardada >= tercera.semana && guardada < domingo ? guardada : domingo);
  }

  const semanas = new Map();
  for (const h of habitos) {
    const propias = hojas.filter((x) => x.habito === h.id);
    const ausencia = Math.max(4, h.umbral);
    llega('tucaneta', propias[49]?.fecha);
    propias.forEach((x, i) => {
      // Volver: había hojas antes, y al menos cuatro días previstos (o su plazo) sin ninguna.
      if (i > 0 && diferencia(propias[i - 1].fecha, x.fecha) > ausencia && faltasSeguidas(h, indice, x.fecha) >= ausencia) llega('barranquero', x.fecha);
      const lunes = lunesDe(x.fecha);
      if (!semanas.has(lunes)) semanas.set(lunes, new Map());
      if (!semanas.get(lunes).has(h.id)) semanas.get(lunes).set(h.id, x.fecha);
    });
  }
  for (const [lunes, primeras] of semanas) {
    if (primeras.size < 3) continue;
    const dias = Array.from({ length: 7 }, (_, i) => sumar(lunes, i));
    const activos = habitos.filter((h) => dias.some((f) => aplica(h, f)));
    if (activos.every((h) => primeras.has(h.id))) llega('gallito', [...primeras.values()].sort().at(-1));
  }
  return r;
}

/** Quiénes están hoy en el árbol: los recién llegados y otros que cambian cada día. */
export function visitasDe(mapa, fecha, cuantos = 3) {
  const mezcla = (id) => [...`${fecha}${id}`].reduce((a, ch) => Math.imul(a ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const presentes = [...mapa].filter(([, f]) => f <= fecha);
  const nuevos = presentes.filter(([, f]) => diferencia(f, fecha) <= 1).map(([id]) => id);
  const otros = presentes.map(([id]) => id).filter((id) => !nuevos.includes(id)).sort((a, b) => mezcla(a) - mezcla(b));
  return [...nuevos, ...otros].slice(0, Math.max(cuantos, nuevos.length));
}

export const visitante = (id) => VISITANTES.find((v) => v.id === id);
