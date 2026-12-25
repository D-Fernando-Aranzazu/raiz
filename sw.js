// Service worker: guarda la app para usarla sin internet y, si el navegador lo
// permite, da el aviso de "nunca dos seguidos" con la app cerrada.
// Al publicar cambios, sube este número: así el teléfono sabe que hay algo nuevo.
const VERSION = '2.2.1';
const CACHE = `raiz-${VERSION}`;
const ARCHIVOS = [
  './', 'index.html', 'manifest.webmanifest', 'css/estilo.css',
  'js/app.js', 'js/arbol.js', 'js/aves.js', 'js/carpeta.js', 'js/copia.js', 'js/db.js', 'js/dominio.js', 'js/ejemplo.js', 'js/escena.js',
  'js/estado.js', 'js/fechas.js', 'js/fondo.js', 'js/ideas.js', 'js/miradas.js', 'js/sistema.js',
  'js/sonido.js', 'js/tema.js', 'js/ui.js', 'js/visitantes.js',
  'js/vistas/ajustes.js', 'js/vistas/arbol.js', 'js/vistas/carpeta.js', 'js/vistas/cuaderno.js', 'js/vistas/habito.js', 'js/vistas/hoy.js',
  'js/vistas/momento.js', 'js/vistas/patrones.js', 'js/vistas/rama.js', 'js/vistas/revision.js',
  'iconos/icono.svg', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/mascara-512.png',
];

self.addEventListener('install', (e) => {
  // "reload" evita guardar copias viejas del caché del navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Solo borra lo de Raíz: en github.io varios proyectos comparten dirección.
    for (const n of await caches.keys()) if (n.startsWith('raiz-') && n !== CACHE) await caches.delete(n);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'actualizar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const pagina = e.request.mode === 'navigate';
    const guardado = await c.match(pagina ? 'index.html' : e.request, { ignoreSearch: true });
    return guardado ?? fetch(e.request);
  })());
});

// ---------- Aviso con la app cerrada ----------

const pedir = (p) => new Promise((ok, mal) => {
  p.onsuccess = () => ok(p.result);
  p.onerror = () => mal(p.error);
});

async function revisarAvisos() {
  const abrir = indexedDB.open('raiz');
  // Si la base aún no existe, no la creamos desde aquí.
  abrir.onupgradeneeded = () => abrir.transaction.abort();
  const db = await pedir(abrir).catch(() => null);
  if (!db) return;
  try {
    const leer = (clave) => pedir(db.transaction('meta').objectStore('meta').get(clave)).then((x) => x?.valor);
    const [avisos = [], corte = 3, dados = []] = await Promise.all(['avisos', 'corte', 'avisosDados'].map(leer));
    const d = new Date();
    d.setHours(d.getHours() - corte);
    const hoy = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    const llave = (a) => `${a.habito}|${a.ausencia ?? a.fecha}`;
    // Cada ausencia se avisa una sola vez, y todas juntas en un solo mensaje.
    const nuevos = avisos.filter((a) => a.fecha <= hoy && !dados.includes(llave(a)));
    if (!nuevos.length) return;
    await self.registration.showNotification('Raíz', {
      body: nuevos.slice(0, 3).map((a) => a.texto).join('\n'),
      icon: 'iconos/icono-192.png', tag: 'raiz-aviso', lang: 'es', silent: true,
    });
    const valor = [...dados, ...nuevos.map(llave)].slice(-60);
    await pedir(db.transaction('meta', 'readwrite').objectStore('meta').put({ clave: 'avisosDados', valor }));
  } finally {
    db.close();
  }
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'raiz-avisos') e.waitUntil(revisarAvisos());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [abierta] = await self.clients.matchAll({ type: 'window' });
    return abierta ? abierta.focus() : self.clients.openWindow('./index.html#hoy');
  })());
});
