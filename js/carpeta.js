// Copia de salida en una carpeta elegida, por ejemplo una que Syncthing lleva al computador.
// Solo escribe raiz-copia.json: nunca trae datos de ahí a la app ni borra nada de la carpeta.
// Chrome en Android recuerda la carpeta, pero olvida el permiso de escribir al cerrar la app:
// entonces hace falta un toque (`reactivar`). Mientras el permiso dure, la copia va sola.
import { copiaLegible, duenoDe } from './copia.js';
import { alEscribir, leerTodo } from './db.js';
import { ajustar, corte, datos, hoy } from './estado.js';

export const ARCHIVO = 'raiz-copia.json';
export const puedeCarpeta = 'showDirectoryPicker' in globalThis;

// { directorio, dispositivo, ultima, copiado }. `copiado` es la huella de lo último que quedó
// escrito: comparada con los datos dice si falta copiar, aunque la app se cierre a medias.
let ficha = {};
let permiso = false;
let pendiente = false;
let error = '';
let reloj;
let avisarCambio = () => {};

// Base aparte: la de tus hábitos no se toca para esto.
function tienda(modo, accion) {
  return new Promise((ok, mal) => {
    const p = indexedDB.open('raiz-carpeta', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('datos');
    p.onerror = () => mal(p.error);
    p.onsuccess = () => {
      const t = p.result.transaction('datos', modo);
      const pedido = accion(t.objectStore('datos'));
      t.oncomplete = () => { p.result.close(); ok(pedido.result); };
      t.onabort = () => { p.result.close(); mal(t.error); };
    };
  });
}
const leerFicha = async () => (await tienda('readonly', (t) => t.get('carpeta'))) ?? {};
async function guardarFicha(nueva) {
  await tienda('readwrite', (t) => t.put(nueva, 'carpeta'));
  ficha = nueva;
}
/** De a uno, aunque haya dos ventanas de Raíz abiertas. */
const enTurno = (trabajo) => (navigator.locks ? navigator.locks.request('raiz-carpeta', trabajo) : trabajo());

export const estado = () => ({
  activa: Boolean(ficha.directorio), nombre: ficha.directorio?.name ?? '', ultima: ficha.ultima ?? 0,
  permiso, pendiente, error,
  // Lo único que amerita avisar: hay algo sin copiar y no se va a copiar solo.
  atrasada: Boolean(ficha.directorio) && pendiente && (!permiso || error !== ''),
});

async function leerArchivo(directorio, nombre) {
  try {
    return await (await (await directorio.getFileHandle(nombre)).getFile()).text();
  } catch (e) {
    if (e.name === 'NotFoundError') return '';
    throw e;
  }
}
async function escribirArchivo(directorio, nombre, texto) {
  const archivo = await directorio.getFileHandle(nombre, { create: true });
  const salida = await archivo.createWritable();
  try {
    await salida.write(texto);
    await salida.close();
  } catch (e) {
    await salida.abort().catch(() => {});
    throw e;
  }
  // Se vuelve a leer: una copia cortada no cuenta como copia.
  if (await (await archivo.getFile()).text() !== texto) throw new Error('La copia quedó incompleta. Toca Copiar ahora para repetirla.');
}

/** Todo lo que escribes, también las revisiones a medias. Se lee de la base: otra ventana pudo cambiar algo. */
async function leerDatos() {
  const { habitos, registros, revisiones, lineas, meta } = await leerTodo();
  return { habitos, registros, revisiones, lineas, borradores: meta.borradores ?? {}, corte: meta.corte ?? corte() };
}
async function huellaDe(x) {
  const suma = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(suma)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

async function copiar(siempre) {
  ficha = await leerFicha(); // Otra ventana pudo copiar o cambiar la carpeta.
  const { directorio, dispositivo } = ficha;
  if (!directorio) { pendiente = false; return; }
  permiso = await directorio.queryPermission({ mode: 'readwrite' }) === 'granted';
  const todo = await leerDatos();
  const huella = await huellaDe(todo);
  pendiente = huella !== ficha.copiado;
  if (!permiso || !(pendiente || siempre)) return;
  const dueno = duenoDe(await leerArchivo(directorio, ARCHIVO));
  if (dueno && dueno !== dispositivo) throw new Error('En esa carpeta hay una copia de otro aparato y no la voy a pisar. Elige otra carpeta en Ajustes.');
  await escribirArchivo(directorio, ARCHIVO, copiaLegible(todo, dispositivo));
  await guardarFicha({ ...ficha, copiado: huella, ultima: Date.now() });
  pendiente = false;
  if (datos.meta.ultimoRespaldo !== hoy()) await ajustar('ultimoRespaldo', hoy(), false);
}

const EXPLICACION = {
  NotAllowedError: '', // Se explica como permiso perdido, no como falla.
  NotFoundError: 'No encuentro la carpeta de tu copia. Elígela otra vez en Ajustes.',
  QuotaExceededError: 'No hay espacio para guardar la copia en tu carpeta.',
};
/** Mira si falta copiar algo y, si hay permiso, lo copia. Nunca lanza: lo que pase queda en `estado()`. */
async function ponerAlDia(siempre = false) {
  clearTimeout(reloj);
  try {
    await enTurno(() => copiar(siempre));
    error = '';
  } catch (e) {
    console.warn('Copia en carpeta:', e);
    if (e.name === 'NotAllowedError') permiso = false;
    error = EXPLICACION[e.name] ?? (e instanceof DOMException ? 'No se pudo escribir en la carpeta de tu copia.' : e.message);
  }
  avisarCambio();
  return Boolean(ficha.directorio) && permiso && !error;
}

/** Pide otra vez el permiso (Chrome exige que sea con un toque) y copia. */
export async function reactivar() {
  if (await ficha.directorio.requestPermission({ mode: 'readwrite' }) === 'granted') return ponerAlDia(true);
  permiso = false;
  error = 'Sin permiso no puedo copiar. Toca de nuevo y elige Permitir. Si Chrome ya no pregunta, elige otra vez la carpeta en Ajustes.';
  avisarCambio();
  return false;
}

/** Abre el selector del sistema. Devuelve null si no se eligió nada. */
export async function elegir() {
  let directorio;
  try {
    directorio = await showDirectoryPicker({ id: 'raiz', mode: 'readwrite' });
  } catch (e) {
    if (e.name === 'AbortError') return null;
    throw e;
  }
  await enTurno(async () => {
    const dispositivo = (await leerFicha()).dispositivo ?? crypto.randomUUID();
    // Una copia de otro aparato, o de antes de reinstalar Raíz, se conserva con otro nombre.
    const previa = await leerArchivo(directorio, ARCHIVO);
    if (previa && duenoDe(previa) !== dispositivo) {
      await escribirArchivo(directorio, `raiz-copia-anterior-${Date.now()}.json`, previa);
      await escribirArchivo(directorio, ARCHIVO, '');
    }
    await guardarFicha({ directorio, dispositivo });
  });
  return ponerAlDia(true);
}

/** Deja de copiar. Lo que ya está en la carpeta se queda ahí. */
export async function soltar() {
  clearTimeout(reloj);
  await enTurno(async () => guardarFicha({ dispositivo: (await leerFicha()).dispositivo }));
  permiso = false;
  pendiente = false;
  error = '';
  avisarCambio();
  return true;
}

export async function iniciar(avisar) {
  if (!puedeCarpeta) return;
  avisarCambio = avisar;
  // Se espera una pausa, para no escribir el archivo con cada letra.
  alEscribir(() => {
    if (!ficha.directorio) return;
    clearTimeout(reloj);
    reloj = setTimeout(ponerAlDia, 1500);
  });
  // Al salir se copia de una vez lo que falte; al volver se revisa el permiso, que también vence.
  document.addEventListener('visibilitychange', () => ponerAlDia());
  await ponerAlDia();
}
