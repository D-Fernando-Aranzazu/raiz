// Acceso a IndexedDB. Todo se queda en este dispositivo.
const NOMBRE = 'raiz';
const TABLAS = { habitos: 'id', registros: 'clave', revisiones: 'semana', meta: 'clave', lineas: 'fecha' };
const DATOS = ['habitos', 'registros', 'revisiones', 'lineas'];
let conexion;

function abrir() {
  conexion ??= new Promise((ok, mal) => {
    const p = indexedDB.open(NOMBRE, 2);
    p.onupgradeneeded = () => {
      // Solo agrega lo que falte: al actualizar, los datos existentes no se tocan.
      for (const [tabla, llave] of Object.entries(TABLAS)) {
        if (!p.result.objectStoreNames.contains(tabla)) p.result.createObjectStore(tabla, { keyPath: llave });
      }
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
/** Guarda un hábito junto con sus registros retocados: o queda todo, o nada. */
export const guardarPlan = (habito, registros) =>
  transaccion(['habitos', 'registros'], 'readwrite', (t) => {
    t.objectStore('habitos').put(habito);
    for (const r of registros) t.objectStore('registros').put(r);
  });
export const borrar = (tabla, llave) =>
  transaccion([tabla], 'readwrite', (t) => void t.objectStore(tabla).delete(llave));

/** Cambia hábitos, registros, revisiones y líneas de una vez (importar). La configuración no se toca. */
export const reemplazarTodo = (datos) =>
  transaccion(DATOS, 'readwrite', (t) => {
    for (const n of DATOS) {
      const tabla = t.objectStore(n);
      tabla.clear();
      for (const x of datos[n] ?? []) tabla.put(x);
    }
  });
