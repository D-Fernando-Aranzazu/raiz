// Acceso a IndexedDB. Todo se queda en este dispositivo.
const NOMBRE = 'raiz';
const TABLAS = { habitos: 'id', registros: 'clave', revisiones: 'semana', meta: 'clave' };
let conexion;

function abrir() {
  conexion ??= new Promise((ok, mal) => {
    const p = indexedDB.open(NOMBRE, 1);
    p.onupgradeneeded = () => {
      for (const [tabla, llave] of Object.entries(TABLAS)) p.result.createObjectStore(tabla, { keyPath: llave });
    };
    p.onsuccess = () => {
      p.result.onversionchange = () => p.result.close();
      ok(p.result);
    };
    p.onerror = () => mal(p.error);
  });
  return conexion;
}

/** Ejecuta `trabajo` en una sola transacción: o se guarda todo, o nada. */
async function transaccion(tablas, modo, trabajo) {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const t = db.transaction(tablas, modo);
    const salida = trabajo(t);
    t.oncomplete = () => ok(salida);
    t.onerror = t.onabort = () => mal(t.error ?? new Error('No se pudo guardar'));
  });
}

export async function leerTodo() {
  const pedidos = await transaccion(Object.keys(TABLAS), 'readonly', (t) =>
    Object.keys(TABLAS).map((n) => [n, t.objectStore(n).getAll()]));
  const datos = Object.fromEntries(pedidos.map(([n, p]) => [n, p.result]));
  datos.meta = Object.fromEntries(datos.meta.map((m) => [m.clave, m.valor]));
  return datos;
}

export const guardar = (tabla, valor) =>
  transaccion([tabla], 'readwrite', (t) => void t.objectStore(tabla).put(valor));
export const borrar = (tabla, llave) =>
  transaccion([tabla], 'readwrite', (t) => void t.objectStore(tabla).delete(llave));

/** Cambia hábitos, registros y revisiones de una vez (importar). La configuración no se toca. */
export const reemplazarTodo = (datos) =>
  transaccion(['habitos', 'registros', 'revisiones'], 'readwrite', (t) => {
    for (const n of ['habitos', 'registros', 'revisiones']) {
      const tabla = t.objectStore(n);
      tabla.clear();
      for (const x of datos[n]) tabla.put(x);
    }
  });
