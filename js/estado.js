// Datos en memoria + guardado. Las pantallas leen de `datos` y cambian todo por aquí.
import * as db from './db.js';
import * as D from './dominio.js';
import { diaDe } from './fechas.js';
import { llegadas } from './visitantes.js';

export const datos = { habitos: [], registros: [], revisiones: [], lineas: [], meta: {}, indice: new Map() };
/** Hoja recién nacida o ave recién llegada, para que Hoy la reciba con su animación. */
export const recien = { nueva: null, llegando: null };
const canal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('raiz') : null;

export const corte = () => datos.meta.corte ?? 3;
export const hoy = () => diaDe(new Date(), corte());

export async function cargar() {
  Object.assign(datos, await db.leerTodo());
  datos.habitos.sort((a, b) => a.ranura - b.ranura);
  datos.indice = D.indexar(datos.registros);
}

/** Si la app está abierta en dos pestañas, la otra se entera. */
export const alCambiarEnOtraPestana = (f) => canal?.addEventListener('message', f);

/** Mientras se escribe, avisa a la otra ventana cuando haya una pausa. */
let pausa;
const difundirLuego = () => { clearTimeout(pausa); pausa = setTimeout(() => canal?.postMessage('cambio'), 400); };

async function despuesDeCambiar() {
  // El service worker lee esta lista para avisar con la app cerrada.
  await ajustar('avisos', D.proximosAvisos(datos.habitos, datos.indice, hoy()), false);
  canal?.postMessage('cambio');
}

export async function ajustar(clave, valor, difundir = true) {
  datos.meta[clave] = valor;
  await db.guardar('meta', { clave, valor });
  if (difundir) canal?.postMessage('cambio');
}

export async function guardarHabito(cambiado) {
  const h = { ...cambiado, editado: Date.now() }; // Al combinar copias gana el plan más reciente.
  const i = datos.habitos.findIndex((x) => x.id === h.id);
  const antes = datos.habitos[i];
  // Los días de la versión 1 no guardaban qué se hizo. Si el plan cambia, se les
  // anota el texto que tenía, para que el total del pasado no se mueva.
  const sinTexto = antes && (antes.completa !== h.completa || antes.minima !== h.minima)
    ? datos.registros.filter((r) => r.habito === h.id && D.cumplido(r) && !r.hecho) : [];
  for (const r of sinTexto) r.hecho = r.estado === 'completo' ? antes.completa : antes.minima;
  if (i < 0) datos.habitos.push(h);
  else datos.habitos[i] = h;
  await db.guardarPlan(h, sinTexto);
  await despuesDeCambiar();
}

/** Cambia la hora en que termina el día, sin dejar en el futuro un hábito creado hace un rato. */
export async function cambiarCorte(horas) {
  await ajustar('corte', horas);
  const dia = hoy();
  for (const h of datos.habitos.filter((x) => x.creado > dia)) {
    for (const r of datos.registros.filter((x) => x.habito === h.id && x.fecha > dia)) {
      const clave = D.clave(h.id, dia);
      if (!datos.indice.has(clave)) await poner(clave, { ...r, clave, fecha: dia });
      await poner(r.clave, null);
    }
    await guardarHabito({ ...h, creado: dia, horarios: h.horarios.map((x) => (x.desde > dia ? { ...x, desde: dia } : x)) });
  }
}

export const tieneRegistros = (id) => datos.registros.some((r) => r.habito === id);

/** Solo se elimina un hábito sin historia (creado por error). Con historia, se pausa. */
export async function eliminarHabito(id) {
  if (tieneRegistros(id)) throw new Error('Este hábito ya tiene hojas. Ponlo en pausa.');
  datos.habitos = datos.habitos.filter((h) => h.id !== id);
  await db.borrar('habitos', id);
  await despuesDeCambiar();
}

/** Pone un registro tal cual, o lo quita si es null. Sirve también para deshacer. */
export async function poner(clave, r) {
  datos.registros = datos.registros.filter((x) => x.clave !== clave);
  if (r) {
    datos.registros.push(r);
    datos.indice.set(clave, r);
    await db.guardar('registros', r);
  } else {
    datos.indice.delete(clave);
    await db.borrar('registros', clave);
  }
  await despuesDeCambiar();
}

/** Marca un día. Con estado null borra la marca. Devuelve { llego, previo }: el ave recién llegada y lo que había. */
export async function marcar(habito, fecha, estado) {
  const clave = D.clave(habito, fecha);
  const antes = arribos();
  const plan = datos.habitos.find((h) => h.id === habito);
  // Se lee de la base: otra ventana pudo escribir la nota.
  const previo = await db.leer('registros', clave) ?? null;
  // `hecho` guarda qué se hizo: si el plan cambia después, el pasado no se reescribe.
  await poner(clave, estado && {
    clave, habito, fecha, estado, nota: previo?.nota ?? '', editado: Date.now(),
    hecho: estado === 'no' ? '' : estado === 'completo' ? plan.completa : plan.minima,
  });
  const llego = [...arribos().keys()].find((id) => !antes.has(id)) ?? null;
  Object.assign(recien, { nueva: estado ? clave : null, llegando: llego });
  return { llego, previo };
}

/** La línea del día. Vacía, se borra. */
export async function escribirLinea(fecha, texto) {
  datos.lineas = datos.lineas.filter((l) => l.fecha !== fecha);
  if (texto) {
    const l = { fecha, texto, editado: Date.now() };
    datos.lineas.push(l);
    await db.guardar('lineas', l);
  } else {
    await db.borrar('lineas', fecha);
  }
  difundirLuego();
}

/** Quién ha llegado y cuándo. A quien ya conociste en el cuaderno no se le retira la visita. */
export function arribos() {
  const mapa = llegadas(datos);
  for (const [id, fecha] of Object.entries(datos.meta.arribos ?? {})) if (!mapa.has(id)) mapa.set(id, fecha);
  return mapa;
}
/** Aves que llegaron y aún no se han visto en el cuaderno. */
export const porConocer = () => {
  const vistos = datos.meta.visitantesVistos ?? [];
  return [...arribos().keys()].filter((id) => !vistos.includes(id));
};
export async function conocer() {
  const mapa = arribos();
  await ajustar('visitantesVistos', [...mapa.keys()], false);
  await ajustar('arribos', Object.fromEntries(mapa), false);
}

export async function anotar(clave, nota) {
  const r = datos.indice.get(clave);
  if (!r) return;
  Object.assign(r, { nota, editado: Date.now() });
  await db.guardar('registros', r);
  difundirLuego();
}

export async function guardarRevision(r) {
  datos.revisiones = [...datos.revisiones.filter((x) => x.semana !== r.semana), r];
  await db.guardar('revisiones', r);
  canal?.postMessage('cambio');
}

export async function reemplazar(nuevos) {
  const limpios = { habitos: nuevos.habitos, registros: nuevos.registros, revisiones: nuevos.revisiones, lineas: nuevos.lineas ?? [] };
  await db.reemplazarTodo(limpios);
  await cargar();
  await despuesDeCambiar();
}
