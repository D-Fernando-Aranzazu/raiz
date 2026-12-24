// Datos en memoria + guardado. Las pantallas leen de `datos` y cambian todo por aquí.
import * as db from './db.js';
import * as D from './dominio.js';
import { diaDe } from './fechas.js';

export const datos = { habitos: [], registros: [], revisiones: [], meta: {}, indice: new Map() };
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

export async function guardarHabito(h) {
  const i = datos.habitos.findIndex((x) => x.id === h.id);
  if (i < 0) datos.habitos.push(h);
  else datos.habitos[i] = h;
  await db.guardar('habitos', h);
  await despuesDeCambiar();
}

export const tieneRegistros = (id) => datos.registros.some((r) => r.habito === id);

/** Solo se elimina un hábito sin historia (creado por error). Con historia, se pausa. */
export async function eliminarHabito(id) {
  if (tieneRegistros(id)) throw new Error('Este hábito ya tiene hojas. Ponlo en pausa.');
  datos.habitos = datos.habitos.filter((h) => h.id !== id);
  await db.borrar('habitos', id);
  await despuesDeCambiar();
}

/** Marca un día. Con estado null borra la marca. */
export async function marcar(habito, fecha, estado) {
  const clave = D.clave(habito, fecha);
  const previo = datos.indice.get(clave);
  datos.registros = datos.registros.filter((r) => r.clave !== clave);
  if (estado) {
    const r = { clave, habito, fecha, estado, nota: previo?.nota ?? '', editado: Date.now() };
    datos.registros.push(r);
    datos.indice.set(clave, r);
    await db.guardar('registros', r);
  } else {
    datos.indice.delete(clave);
    await db.borrar('registros', clave);
  }
  await despuesDeCambiar();
}

export async function anotar(clave, nota) {
  const r = datos.indice.get(clave);
  if (!r) return;
  Object.assign(r, { nota, editado: Date.now() });
  await db.guardar('registros', r);
}

export async function guardarRevision(r) {
  datos.revisiones = [...datos.revisiones.filter((x) => x.semana !== r.semana), r];
  await db.guardar('revisiones', r);
  canal?.postMessage('cambio');
}

export async function reemplazar(nuevos) {
  const limpios = { habitos: nuevos.habitos, registros: nuevos.registros, revisiones: nuevos.revisiones };
  await db.reemplazarTodo(limpios);
  await cargar();
  await despuesDeCambiar();
}
