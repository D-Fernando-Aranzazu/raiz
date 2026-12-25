// Prueba de punta a punta en Chrome real, sin dependencias: `npm run test:navegador`.
// Usa un perfil temporal: no toca tus datos ni tu Chrome. Con --capturas guarda imágenes.
// Son nueve partes independientes que corren a la vez, cada una con su Chrome.
// Para correr una sola: node pruebas/navegador.mjs --parte=copias
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iniciar } from '../herramientas/servidor.mjs';

const PARTE = process.argv.find((a) => a.startsWith('--parte='))?.slice(8);
if (!PARTE) {
  const lanzar = (parte) => new Promise((ok) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), `--parte=${parte}`, ...process.argv.slice(2)]);
    let salida = '';
    for (const canal of [p.stdout, p.stderr]) canal.on('data', (d) => { salida += d; });
    p.on('exit', (codigo) => { console.log(`[${parte}]\n${salida}`); ok(codigo); });
  });
  // Cuatro a la vez, las largas primero: más navegadores juntos falsean los tiempos.
  const cola = ['pantallas', 'carpeta', 'regresos', 'flujo', 'detalles', 'copias', 'novedades', 'anio', 'toques'];
  const codigos = [];
  await Promise.all(Array.from({ length: 4 }, async () => { while (cola.length) codigos.push(await lanzar(cola.shift())); }));
  process.exit(codigos.some(Boolean) ? 1 : 0);
}

const CAPTURAS = process.argv.includes('--capturas') && fileURLToPath(new URL('./capturas/', import.meta.url));
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('No encontré Chrome. Indica su ruta en la variable CHROME.');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const temporal = mkdtempSync(join(tmpdir(), 'raiz-prueba-'));
let servidor = await iniciar(0);
const { port } = servidor.address();
const URL_APP = `http://localhost:${port}/`;
const proceso = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(temporal, 'perfil')}`,
  // Avisos dentro de Chrome, no en el centro de notificaciones de Windows.
  '--disable-features=NativeNotifications', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });

const ws = await new Promise((ok, mal) => {
  let texto = '';
  proceso.stderr.on('data', (d) => {
    texto += d;
    const m = texto.match(/ws:\/\/\S+/);
    if (m) ok(new WebSocket(m[0]));
  });
  proceso.once('exit', () => mal(new Error(`Chrome no abrió: ${texto}`)));
});
await new Promise((ok) => ws.addEventListener('open', ok));

let n = 0;
const pendientes = new Map();
const oyentes = [];
ws.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const { ok, mal } = pendientes.get(m.id);
    pendientes.delete(m.id);
    if (m.error) mal(new Error(m.error.message)); else ok(m.result);
  } else oyentes.forEach((f) => f(m));
});
const enviar = (method, params = {}, sessionId) => new Promise((ok, mal) => {
  pendientes.set(++n, { ok, mal });
  ws.send(JSON.stringify({ id: n, method, params, sessionId }));
});

const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
const cdp = (m, p) => enviar(m, p, sessionId);
const errores = [];
let registroSW;
oyentes.push((m) => {
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  // Chrome pide favicon.ico por su cuenta al abrir un archivo suelto: no es de la app.
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !m.params.entry.url?.endsWith('/favicon.ico')) errores.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  if (m.method === 'ServiceWorker.workerRegistrationUpdated') {
    // Chrome registra también los de sus extensiones: solo interesa el de Raíz.
    registroSW = m.params.registrations.find((r) => r.scopeURL === URL_APP)?.registrationId ?? registroSW;
  }
});
for (const d of ['Page', 'Runtime', 'Log', 'ServiceWorker']) await cdp(`${d}.enable`);

// Un vigía mira todo lo que se pinta en cualquier parte del recorrido, aunque dure un instante:
// textos, lo que lee un lector de pantalla y lo escrito en los campos.
const roturas = new Set();
await cdp('Runtime.addBinding', { name: 'avisarRotura' });
oyentes.push((m) => { if (m.method === 'Runtime.bindingCalled' && m.params.name === 'avisarRotura') roturas.add(m.params.payload); });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{
  const ROTO = /(^|[^\\p{L}\\p{N}_])(false|null)(?![\\p{L}\\p{N}_])|undefined|NaN|Invalid Date|\\[object /u;
  const ATRIBUTOS = ['aria-label', 'aria-valuetext', 'title', 'placeholder', 'alt', 'href'];
  const revisar = (t, donde) => { if (t && ROTO.test(t)) avisarRotura(location.hash + ' ' + donde + ': ' + t.trim().slice(0, 120)); };
  const mirar = (n) => {
    if (n.nodeType === 3) return revisar(n.data, 'texto');
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
    for (const a of ATRIBUTOS) revisar(n.getAttribute(a), a);
    if ('value' in n && typeof n.value === 'string') revisar(n.value, 'valor');
    n.childNodes.forEach(mirar);
  };
  new MutationObserver((cambios) => { for (const c of cambios) { c.addedNodes.forEach(mirar); if (c.type !== 'childList') mirar(c.target); } })
    .observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
}` });

const js = async (codigo) => {
  const r = await cdp('Runtime.evaluate', { expression: `(async () => { ${codigo} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const hasta = async (condicion, que = condicion) => {
  for (let i = 0; i < 100; i++) {
    if (await js(`return Boolean(${condicion})`).catch(() => false)) return;
    await espera(50);
  }
  throw new Error(`Se agotó la espera: ${que}`);
};
let reloj;
/** Fija el "ahora" de la página, para probar turnos, domingos y ausencias. */
const fijarFecha = async (iso) => {
  if (reloj) await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: reloj });
  const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const Real = Date, salto = new Real('${iso}').getTime() - Real.now();
    globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + salto); } static now() { return Real.now() + salto; } };
  }` });
  reloj = identifier;
};
const abrir = async (hash = '') => {
  await cdp('Page.navigate', { url: 'about:blank' });
  await cdp('Page.navigate', { url: URL_APP + hash });
  await hasta(`document.querySelector('#menu a')`, `abrir ${hash}`);
};
const ver = async (hash) => { await js(`location.hash = '${hash}'`); await espera(120); };
const clic = (selector) => js(`const e = document.querySelector(${JSON.stringify(selector)}); if (!e) throw new Error('No está: ' + ${JSON.stringify(selector)}); e.click();`);
const escribir = (selector, valor) => js(`const e = document.querySelector('${selector}'); e.value = ${JSON.stringify(valor)}; e.dispatchEvent(new Event('input', { bubbles: true }));`);
const texto = (selector = '#vista') => js(`return document.querySelector('${selector}')?.innerText ?? ''`);
const pantalla = (width, height, mobile = true) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const foto = async (nombre, ms = 150) => {
  if (!CAPTURAS) return;
  mkdirSync(CAPTURAS, { recursive: true });
  await espera(ms);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(CAPTURAS, `${nombre}.png`), Buffer.from(data, 'base64'));
};
const sinDesborde = async (donde) => assert.ok(await js(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`), `desborde horizontal en ${donde}`);

let bien = 0;
let mal = 0;
const paso = async (nombre, f) => {
  try { await f(); bien++; console.log(`✔ ${nombre}`); } catch (e) { mal++; console.log(`✖ ${nombre}\n  ${e.message}`); }
};

try {
  await pantalla(390, 844);
  await { flujo, copias, carpeta, pantallas, anio, novedades, regresos, detalles, toques }[PARTE]();
  await paso('ninguna pantalla mostró «false», «null», «undefined» ni «NaN»', async () => assert.deepEqual([...roturas], []));
  await paso('sin errores en la consola', async () => assert.deepEqual(errores, []));
} finally {
  await cerrar();
}
console.log(`\n${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);

async function flujo() {
  await fijarFecha('2026-03-04T20:00:00'); // miércoles

  await paso('abre vacía e invita a empezar', async () => {
    await abrir();
    assert.match(await texto(), /Cada hábito será una rama/);
    await foto('01-bienvenida');
  });

  await paso('no deja crear un hábito sin el plan completo', async () => {
    await ver('#habito/nuevo');
    await escribir('#c-nombre', 'Leer');
    await clic('.formulario .principal');
    assert.match(await texto('#e-si'), /Falta la señal/);
    assert.match(await texto('#e-minima'), /día malo/);
    assert.equal(await js(`return location.hash`), '#habito/nuevo');
    await escribir('#c-si', 'son las 7:00');
    assert.match(await texto(), /Eso parece una hora/);
    await foto('02-formulario');
  });

  await paso('crea un hábito desde una idea', async () => {
    await ver('#habito/nuevo?idea=leer');
    await clic('.formulario .principal');
    await hasta(`document.querySelector('.habito')`);
    assert.match(await texto('.plan'), /Si termino de almorzar, entonces leo 2 páginas\./);
  });

  await paso('marca Completo, sale una hoja y se conserva al recargar', async () => {
    await clic('.opcion.completo');
    await hasta(`document.querySelectorAll('.hoja').length === 1`);
    assert.equal(await js(`return document.querySelectorAll('.hoja.nueva').length`), 1);
    await escribir('.habito .campo-nota', 'empecé por fin');
    await foto('03-primera-hoja', 1200);
    await abrir();
    assert.equal(await js(`return document.querySelector('.opcion.completo').getAttribute('aria-pressed')`), 'true');
    assert.equal(await js(`return document.querySelector('.habito .campo-nota').value`), 'empecé por fin');
  });

  await paso('tocar la misma opción la desmarca; Mínimo y No hoy también se guardan', async () => {
    await clic('.opcion.completo');
    await hasta(`document.querySelectorAll('.hoja').length === 0`);
    await clic('.opcion.no');
    await hasta(`document.querySelector('.opcion.no[aria-pressed=true]')`);
    assert.equal(await js(`return document.querySelectorAll('.hoja').length`), 0);
    await clic('.opcion.minimo');
    await hasta(`document.querySelectorAll('.hoja').length === 1`);
  });

  await paso('después de medianoche sigue contando el mismo día', async () => {
    await fijarFecha('2026-03-05T01:30:00');
    await abrir();
    assert.match(await texto(), /aún cuenta como miércoles/);
    assert.match(await texto('h1'), /4 de marzo/);
  });

  await paso('un día sin marcar calla; dos seguidos avisan', async () => {
    await fijarFecha('2026-03-06T12:00:00');
    await abrir();
    assert.equal(await js(`return document.querySelector('.aviso')`), null);
    await fijarFecha('2026-03-07T12:00:00');
    await abrir();
    assert.match(await texto('.aviso'), /Van dos días sin Leer\. Hoy basta con: 2 páginas\./);
    await foto('04-aviso');
  });

  await paso('si queda abierta hasta el otro día, se pone al día sola', async () => {
    await clic('.opcion.no');
    await hasta(`document.querySelector('.habito .campo-nota')`);
    await js(`document.querySelector('.habito .campo-nota').focus();
      const Antes = Date; globalThis.Date = class extends Antes { constructor(...a) { a.length ? super(...a) : super(Antes.now() + 864e5); } static now() { return Antes.now() + 864e5; } };
      document.dispatchEvent(new Event('visibilitychange'));`);
    assert.match(await texto('h1'), /8 de marzo/);
    await abrir();
    await clic('.opcion.no');
    await hasta(`!document.querySelector('.habito .campo-nota')`);
  });

  await paso('se puede marcar un día pasado', async () => {
    await clic('#dia-antes');
    await hasta(`document.querySelector('h1').textContent === 'ayer'`);
    await clic('.opcion.completo');
    await hasta(`document.querySelectorAll('.hoja').length === 2`);
    await ver('#hoy');
    assert.equal(await js(`return document.querySelector('.aviso')`), null);
  });

  await paso('el domingo ofrece la revisión, la guarda y recuerda el ajuste', async () => {
    await fijarFecha('2026-03-08T19:00:00');
    await abrir();
    assert.match(await texto(), /La semana está lista/);
    await ver('#revision');
    await escribir('#r-funciono', 'leer apenas almuerzo');
    await escribir('#r-ajuste', 'dejar el libro en la mesa');
    await abrir('#revision');
    assert.equal(await js(`return document.querySelector('#r-ajuste').value`), 'dejar el libro en la mesa', 'borrador');
    await clic('.formulario .principal');
    await hasta(`location.hash === '#arbol' && document.querySelector('.flores circle')`);
    await ver('#hoy');
    assert.match(await texto('.recado'), /Esta semana decidiste: «?dejar el libro en la mesa/);
  });

}

async function copias() {
  await fijarFecha('2026-03-08T19:00:00');
  await abrir();
  await js(`const D = await import('./js/dominio.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
    const reg = (fecha, estado) => ({ clave: D.clave('a', fecha), habito: 'a', fecha, estado, nota: '', editado: 1 });
    await e.reemplazar({ habitos: [D.crearHabito(IDEAS.leer, { id: 'a', hoy: '2026-03-04', ranura: 0 })],
      registros: [reg('2026-03-04', 'minimo'), reg('2026-03-06', 'completo')],
      revisiones: [{ semana: '2026-03-02', funciono: 'x', noFunciono: '', ajuste: '', editado: 1 }] });`);

  await paso('a la semana recuerda la copia, y exportar la descarga', async () => {
    await fijarFecha('2026-03-13T12:00:00');
    await abrir();
    assert.match(await texto(), /aún no tiene copia/);
    const carpeta = join(temporal, 'descargas');
    mkdirSync(carpeta);
    await enviar('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: carpeta });
    await clic('#copia-ya');
    let archivo;
    for (let i = 0; i < 60 && !archivo; i++) { await espera(50); archivo = readdirSync(carpeta).find((f) => f.endsWith('.json')); }
    assert.equal(archivo, 'raiz-2026-03-13.json');
    const copia = JSON.parse(readFileSync(join(carpeta, archivo), 'utf8'));
    assert.deepEqual([copia.habitos.length, copia.registros.length, copia.revisiones.length], [1, 2, 1]);
    assert.doesNotMatch(await texto(), /aún no tiene copia/);
    copia.habitos.push({ ...copia.habitos[0], id: 'otro', nombre: '<img src=x onerror=alert(1)>' });
    writeFileSync(join(carpeta, 'con-otro.json'), JSON.stringify(copia));
    writeFileSync(join(carpeta, 'ajeno.json'), '{"hola":1}');
  });

  const elegirArchivo = async (nombre) => {
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#archivo' });
    await cdp('DOM.setFileInputFiles', { nodeId, files: [join(temporal, 'descargas', nombre)] });
  };
  await paso('importar rechaza un archivo ajeno, combina uno bueno y se puede deshacer', async () => {
    await ver('#ajustes');
    await elegirArchivo('ajeno.json');
    await hasta(`document.querySelector('.mensaje')?.innerText.includes('no es una copia de Raíz')`);
    await elegirArchivo('con-otro.json');
    await hasta(`document.querySelector('dialog[open]')`);
    await foto('05-importar');
    await clic('dialog button[value=combinar]');
    await hasta(`document.querySelector('.mensaje')?.innerText.includes('2 hábitos')`);
    await ver('#hoy');
    assert.equal(await js(`return document.querySelectorAll('.habito').length`), 2);
    assert.equal(await js(`return document.querySelectorAll('.lista img').length`), 0, 'el texto importado no se ejecuta');
    await clic('.mensaje .enlace');
    await hasta(`document.querySelectorAll('.habito').length === 1`);
  });

  await paso('avisa en segundo plano una sola vez', async () => {
    await enviar('Browser.grantPermissions', { origin: URL_APP.slice(0, -1), permissions: ['notifications'] });
    await js(`const { active } = await navigator.serviceWorker.ready;
      while (active.state !== 'activated') await new Promise((r) => setTimeout(r, 20));
      const e = await import('./js/estado.js'); await e.ajustar('avisos', [{ habito: 'x', fecha: '2020-01-01', texto: 'Van dos días sin Leer.' }]);`);
    const vistos = () => js(`return (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => x.body)`);
    const despertar = () => cdp('ServiceWorker.dispatchPeriodicSyncEvent', { origin: URL_APP.slice(0, -1), registrationId: registroSW, tag: 'raiz-avisos' });
    await despertar();
    for (let i = 0; i < 300 && !(await vistos()).length; i++) await espera(50);
    assert.deepEqual(await vistos(), ['Van dos días sin Leer.']);
    await js(`for (const x of await (await navigator.serviceWorker.ready).getNotifications()) x.close();`);
    for (let i = 0; i < 100 && (await vistos()).length; i++) await espera(50);
    assert.deepEqual(await vistos(), [], 'el primer aviso se cerró');
    await despertar();
    await espera(500);
    assert.deepEqual(await vistos(), [], 'no se repite');
  });

  await paso('funciona con el servidor apagado', async () => {
    servidor.closeAllConnections();
    await new Promise((r) => servidor.close(r));
    servidor = null;
    await assert.rejects(fetch(URL_APP));
    await abrir();
    assert.equal(await js(`return document.querySelectorAll('.habito').length`), 1);
    await clic('.opcion.minimo');
    await hasta(`document.querySelectorAll('.hoja').length === 3`);
  });

}

/** Llena la app con un año inventado, con nombres y notas creíbles. */
async function sembrarAnio() {
  await fijarFecha('2026-12-20T20:00:00'); // domingo
  await abrir();
  await js(`const { arbolDeEjemplo } = await import('./js/ejemplo.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
    const d = arbolDeEjemplo('2026-12-20'); const ideas = Object.values(IDEAS);
    d.habitos.forEach((h, i) => Object.assign(h, { ...ideas[i], dias: undefined, umbral: h.umbral }));
    d.registros = d.registros.filter((r) => r.fecha < '2026-12-20');
    const notas = ['turno doble, llegué fundido', 'me dormí en el bus', 'visita en la casa'];
    d.registros.filter((r) => r.estado === 'no').forEach((r, i) => { r.nota = notas[i % 3]; });
    d.registros.find((r) => r.habito === 'ejemplo-0' && r.fecha >= '2026-11-20' && r.estado === 'completo').nota = 'terminé el capítulo en la sala de espera';
    d.revisiones.at(-1).ajuste = 'dejar los audífonos junto a las llaves';
    const lineas = ['almorcé con mi hermana y nos reímos de todo', 'aprendí la palabra «threshold»', 'llovió toda la tarde, salí tarde del turno'];
    d.lineas.forEach((l, i) => { l.texto = lineas[i % 3]; });
    d.habitos[3].porque = 'para poder trabajar con gente de cualquier parte';
    await e.reemplazar(d);`);
  await abrir();
}

async function novedades() {
  await fijarFecha('2026-03-04T20:00:00');

  await paso('actualizar desde la versión 1 conserva los datos', async () => {
    // Base con la forma exacta que creaba la 1.0, antes de abrir la app nueva.
    await cdp('Page.navigate', { url: `${URL_APP}manifest.webmanifest` });
    await hasta(`location.pathname.endsWith('manifest.webmanifest')`);
    await js(`await new Promise((ok, mal) => { const p = indexedDB.open('raiz', 1);
      p.onupgradeneeded = () => { for (const [t, k] of Object.entries({ habitos: 'id', registros: 'clave', revisiones: 'semana', meta: 'clave' })) p.result.createObjectStore(t, { keyPath: k }); };
      p.onerror = mal; p.onsuccess = () => { const t = p.result.transaction(['habitos', 'registros', 'meta'], 'readwrite');
        t.objectStore('habitos').put({ id: 'v1', nombre: 'Leer', si: 'almuerzo', entonces: 'leo', minima: '2 páginas', completa: '10 páginas', umbral: 2, creado: '2026-03-01', ranura: 0, horarios: [{ desde: '2026-03-01', dias: null }], pausas: [] });
        t.objectStore('registros').put({ clave: 'v1|2026-03-02', habito: 'v1', fecha: '2026-03-02', estado: 'completo', nota: 'de antes', editado: 1 });
        t.objectStore('meta').put({ clave: 'corte', valor: 5 });
        t.oncomplete = () => { p.result.close(); ok(); }; }; })`);
    await abrir();
    assert.equal(await js(`return document.querySelectorAll('.hoja').length`), 1);
    assert.equal(await js(`return (await import('./js/estado.js')).corte()`), 5);
    await ver('#rama/v1');
    assert.match(await texto('.total'), /Al menos 10 páginas desde el 1 de marzo/);
    assert.match(await texto('.razones'), /de antes/);
  });

  await paso('cambiar el plan no reescribe lo ya hecho', async () => {
    await ver('#hoy');
    await clic('.opcion.completo');
    await hasta(`document.querySelectorAll('.hoja').length === 2`);
    await ver('#habito/v1');
    await escribir('#c-completa', '50 páginas');
    await escribir('#c-porque', 'para que mis sobrinos me vean leer');
    await clic('.formulario .principal');
    await hasta(`document.querySelector('.porque')`);
    assert.match(await texto('.total'), /20 páginas/);
    await abrir('#rama/v1'); // Y sigue igual al volver a leer la base.
    assert.match(await texto('.total'), /20 páginas/);
  });

  await paso('el ave que ya merecías te espera y se puede conocer', async () => {
    await ver('#hoy');
    assert.match(await texto('.lista'), /Hay un visitante en tu árbol: Copetón/);
    assert.equal(await js(`return document.querySelectorAll('.ave').length`), 1);
    await ver('#cuaderno');
    assert.match(await texto(), /Llegó con tu primera hoja/);
    assert.equal(await js(`return document.querySelectorAll('.siluetas li').length`), 11);
    await foto('20-cuaderno-inicio');
    await ver('#hoy');
    assert.doesNotMatch(await texto('.lista'), /visitante/);
  });

  await paso('la línea del día se guarda y de noche es una luciérnaga', async () => {
    await escribir('#linea', 'hoy arreglé la app');
    await abrir();
    assert.equal(await js(`return document.querySelector('#linea').value`), 'hoy arreglé la app');
    assert.equal(await js(`return document.querySelectorAll('.luces g').length`), 1);
    await js(`const r = document.querySelector('.luces g circle:last-child').getBoundingClientRect();
      document.querySelector('.arbol').dispatchEvent(new MouseEvent('click', { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true }));`);
    assert.match(await texto('.pie-escena'), /Una línea de hoy.*hoy arreglé la app/);
    await escribir('#linea', '');
    await abrir();
    assert.equal(await js(`return document.querySelectorAll('.luces g').length`), 0);
  });

  await paso('un momento corre, sobrevive a cerrar la app y termina marcando', async () => {
    await clic('.opcion.completo'); // Desmarca hoy.
    await hasta(`document.querySelector('.empezar')`);
    await clic('.empezar');
    await hasta(`document.querySelector('#empezar')`);
    await foto('21-momento-antes');
    await clic('.zona-momento .segmentos button'); // 2 minutos
    await clic('#empezar');
    await hasta(`document.querySelector('.falta')`);
    assert.match(await texto('.falta'), /Quedan 2 minutos/);
    await fijarFecha('2026-03-04T20:01:20');
    await abrir();
    assert.match(await texto('.lista'), /Dejaste un momento de Leer abierto/);
    await ver('#momento/v1');
    assert.match(await texto('.falta'), /menos de un minuto/);
    await foto('22-momento', 1200);
    await fijarFecha('2026-03-04T20:04:00');
    await abrir('#momento/v1');
    assert.equal((await texto('.zona-momento')).replace(/\s+/g, ' ').trim(), 'Ya está. ¿Hasta dónde llegaste? Completo: 50 páginas Mínimo: 2 páginas Cerrar sin marcar');
    await clic('#fue-minimo');
    await hasta(`document.querySelector('.opcion.minimo[aria-pressed=true]')`);
    assert.doesNotMatch(await texto('.lista'), /Dejaste un momento/);
  });

  await paso('volver tras varios días trae al barranquero', async () => {
    await fijarFecha('2026-03-10T09:00:00');
    await abrir();
    assert.equal(await js(`return document.querySelector('.escena').dataset.cielo`), 'dia');
    assert.match(await texto('.porque'), /para que mis sobrinos me vean leer/);
    await clic('.opcion.minimo');
    await hasta(`document.querySelector('.mensaje')`);
    assert.match(await texto('.mensaje'), /Llegó un visitante: Barranquero/);
    assert.equal(await js(`return document.querySelectorAll('.ave.llegando.ave-barranquero').length`), 1);
    await foto('23-llega', 2000);
  });

  await paso('el fondo de pantalla es una imagen del tamaño de la pantalla', async () => {
    const r = await js(`const { crearFondo } = await import('./js/fondo.js'); const { datos } = await import('./js/estado.js');
      const b = await crearFondo(datos, '2026-03-10'); const i = await createImageBitmap(b); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0);
      const colores = new Set(); for (let y = 0; y < i.height; y += 40) colores.add(c.getImageData(i.width / 2, y, 1, 1).data.join()); return [b.type, i.width, i.height, colores.size];`);
    assert.equal(r[0], 'image/png');
    assert.ok(r[1] >= 1080 && r[2] > r[1] && r[3] > 5, JSON.stringify(r));
  });
}

async function pantallas() {
  await sembrarAnio();
  await paso('con un año de datos, ninguna pantalla se desborda en 320, 390 y 1280 px', async () => {
    for (const [ancho, alto, sufijo] of [[390, 844, ''], [320, 640, '-320'], [1280, 800, '-pc']]) {
      await pantalla(ancho, alto, ancho < 900);
      for (const [hash, nombre] of [['#hoy', 'hoy'], ['#arbol', 'arbol'], ['#patrones', 'semana'], ['#patrones?ver=mes', 'mes'], ['#revision', 'revision'], ['#ajustes', 'ajustes'], ['#habito/ejemplo-1', 'editar'], ['#rama/ejemplo-0', 'rama'], ['#momento/ejemplo-3', 'momento'], ['#cuaderno', 'cuaderno']]) {
        await ver(hash);
        await sinDesborde(`${nombre} a ${ancho} px`);
        await foto(`10-${nombre}${sufijo}`);
      }
    }
  });
  await paso('con la letra del teléfono al 175 %, tampoco', async () => {
    await pantalla(360, 740);
    await js(`document.documentElement.style.fontSize = '28px'`);
    for (const hash of ['#hoy', '#arbol', '#patrones', '#patrones?ver=mes', '#revision', '#ajustes', '#habito/ejemplo-1', '#rama/ejemplo-0', '#momento/ejemplo-3', '#cuaderno']) {
      await ver(hash);
      await sinDesborde(`${hash} con letra grande`);
      await foto(`15-grande-${hash.replace(/\W/g, '')}`);
    }
    await js(`document.documentElement.style.fontSize = ''`);
  });
  await paso('volver deja la pantalla donde estaba', async () => {
    await pantalla(390, 844);
    await ver('#hoy');
    await ver('#patrones');
    await js(`scrollTo(0, 500)`);
    await clic('.tendencias strong a');
    await hasta(`location.hash.startsWith('#rama') && document.activeElement.tagName === 'H1'`);
    assert.equal(await js(`return scrollY`), 0);
    await clic('.volver');
    await hasta(`location.hash === '#patrones' && scrollY === 500`);
  });
  if (CAPTURAS) {
    // Se guarda la imagen original, no una captura de ella.
    await pantalla(390, 844);
    const b64 = await js(`const { crearFondo } = await import('./js/fondo.js'); const { datos, hoy } = await import('./js/estado.js');
      const b = new Uint8Array(await (await crearFondo(datos, hoy())).arrayBuffer()); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t);`);
    writeFileSync(join(CAPTURAS, '30-fondo.png'), Buffer.from(b64, 'base64'));
  }
}

async function anio() {
  await sembrarAnio();
  await paso('marcar con un año de hojas es inmediato', async () => {
    await abrir('#hoy');
    const ms = await js(`const t = performance.now(); document.querySelector('.opcion.completo').click(); while (!document.querySelector('.hoja.nueva')) await new Promise((r) => setTimeout(r)); return performance.now() - t;`);
    assert.ok(ms < 400, `marcar tardó ${Math.round(ms)} ms`);
    console.log(`  (marcar con un año de hojas: ${Math.round(ms)} ms)`);
  });

  await paso('tocar una hoja cuenta qué día fue, y el árbol se reproduce', async () => {
    await ver('#arbol');
    await js(`const r = [...document.querySelectorAll('.hoja')].at(-40).getBoundingClientRect();
      document.querySelector('.arbol').dispatchEvent(new MouseEvent('click', { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true }));`);
    assert.match(await texto('.pie-escena'), /^[^,]+, .+:/);
    await foto('11-hoja-tocada');
    const total = await js(`return document.querySelectorAll('.hoja').length`);
    await clic('#crecer');
    await espera(700);
    assert.ok(await js(`return document.querySelectorAll('.hoja').length`) < total);
    await clic('.rama');
  });

  await paso('completar el día cierra con una nota vieja; tema claro', async () => {
    await ver('#hoy');
    for (const id of await js(`return [...document.querySelectorAll('.lista > .habito .opcion.minimo')].map((b) => b.id)`)) {
      await js(`const b = document.getElementById('${id}'); if (b.getAttribute('aria-pressed') !== 'true') b.click();`);
      await espera(80);
    }
    assert.match(await texto('.cierre'), /Listo por hoy/);
    await js(`scrollTo(0, document.body.scrollHeight)`);
    await foto('12-cierre');
    await ver('#ajustes');
    await clic('#tema-claro');
    await espera(100);
    await ver('#hoy');
    await foto('13-claro');
    await ver('#patrones?ver=mes');
    await foto('14-claro-mes');
  });
}

/** Lo que trajo la 2.1: volver sin culpa, no perder nada y no estorbar. */
async function regresos() {
  const sembrar = (extra = '') => js(`const D = await import('./js/dominio.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
    const reg = (habito, fecha, estado = 'completo', nota = '') => ({ clave: D.clave(habito, fecha), habito, fecha, estado, nota, editado: 1 });
    const habitos = ['leer', 'entrenar', 'estudiar'].map((k, i) => D.crearHabito(IDEAS[k], { id: k, hoy: '2026-03-02', ranura: i }));
    const datos = { habitos, registros: habitos.map((x) => reg(x.id, '2026-03-02')), revisiones: [], lineas: [] }; ${extra}
    await e.reemplazar(datos);`);
  await fijarFecha('2026-03-10T12:00:00');
  await abrir();
  await sembrar();
  await abrir();

  await paso('al volver hay un solo recado, y los días fuera no cuentan', async () => {
    assert.equal(await js(`return document.querySelectorAll('.aviso, .porque').length`), 0);
    assert.match(await texto('.recado'), /Hace días que no pasas\. Con una cosa pequeña basta hoy: 2 páginas\./);
    await foto('40-regreso');
    const seca = `document.querySelector('.arbol').getAttribute('aria-label').includes('seca')`;
    assert.ok(await js(`return ${seca}`));
    await clic('#estuve-fuera');
    await hasta(`!document.querySelector('#estuve-fuera')`);
    assert.ok(!await js(`return ${seca}`));
    assert.equal(await js(`return document.querySelectorAll('.habito').length`), 3);
    await clic('.mensaje .enlace');
    await hasta(`document.querySelector('#estuve-fuera')`);
    await clic('#estuve-fuera');
    await hasta(`!document.querySelector('#estuve-fuera')`);
  });

  await paso('lo marcado se pliega al volver a entrar, y se puede corregir', async () => {
    await clic('#completo-leer');
    await hasta(`document.querySelector('#completo-leer[aria-pressed=true]')`);
    assert.equal(await js(`return document.querySelectorAll('.plegada').length`), 0, 'recién marcado sigue abierto');
    await escribir('#nota-leer', 'en el bus');
    await ver('#patrones');
    await ver('#hoy');
    assert.match(await texto('.plegada summary'), /Leer[^]*10 páginas[^]*en el bus/);
    await foto('41-plegado');
  });

  await paso('borrar una marca se puede deshacer, con su nota; el toque doble no borra', async () => {
    await clic('#completo-leer');
    await hasta(`document.querySelector('.mensaje')?.innerText.includes('Marca y nota borradas')`);
    assert.equal(await js(`return document.querySelector('#nota-leer')`), null);
    await clic('.mensaje .enlace');
    await hasta(`document.querySelector('#nota-leer')?.value === 'en el bus'`);
    await clic('#minimo-entrenar');
    await hasta(`document.querySelector('#minimo-entrenar[aria-pressed=true]')`);
    await clic('#minimo-entrenar');
    await espera(150);
    assert.ok(await js(`return document.querySelector('#minimo-entrenar').ariaPressed === 'true'`));
  });

  await paso('marcar dos hábitos muy seguido no pierde ninguno', async () => {
    await espera(500);
    await js(`for (const id of ['minimo-entrenar', 'completo-estudiar']) document.getElementById(id).click();`);
    await hasta(`document.querySelector('#completo-estudiar[aria-pressed=true]') && document.querySelector('#minimo-entrenar[aria-pressed=false]')`);
    await espera(500);
    await js(`for (const id of ['minimo-entrenar', 'completo-estudiar']) document.getElementById(id).click();`);
    await hasta(`document.querySelector('#minimo-entrenar[aria-pressed=true]') && document.querySelector('#completo-estudiar[aria-pressed=false]')`);
  });

  await paso('«Lo demás, hoy no» aparece solo si ayuda, y se deshace', async () => {
    assert.equal(await js(`return document.querySelector('#lo-demas')`), null, 'queda uno solo');
    await espera(500);
    await clic('#minimo-entrenar');
    await hasta(`document.querySelector('#lo-demas')`);
    await clic('#lo-demas');
    await hasta(`document.querySelector('.cierre')`);
    assert.equal(await js(`return document.querySelectorAll('.opcion.no[aria-pressed=true]').length`), 2);
    await clic('.mensaje .enlace');
    await hasta(`document.querySelector('#lo-demas')`);
  });

  await paso('un momento que cruza al otro día cuenta para el que empezó', async () => {
    await fijarFecha('2026-03-10T23:50:00');
    await abrir('#momento/estudiar');
    await clic('#empezar');
    await hasta(`document.querySelector('.falta')`);
    await fijarFecha('2026-03-11T08:00:00');
    await abrir('#momento/estudiar');
    assert.match(await texto('.zona-momento'), /Lo empezaste ayer: cuenta para ese día/);
    await clic('#fue-minimo');
    await hasta(`location.hash === '#hoy?dia=2026-03-10'`);
    assert.deepEqual(await js(`const { datos } = await import('./js/estado.js'); return datos.registros.filter((r) => r.habito === 'estudiar').map((r) => r.fecha).sort()`), ['2026-03-02', '2026-03-10']);
  });

  await paso('un formulario a medias no se vacía solo, y el error se va al corregir', async () => {
    await ver('#habito/nuevo');
    assert.equal(await js(`return document.querySelectorAll('.ideas li').length`), 3, 'solo ideas sin usar');
    await clic('.formulario .principal');
    assert.match(await texto('#e-nombre'), /nombre corto/);
    await escribir('#c-nombre', 'Caminar');
    assert.equal(await texto('#e-nombre'), '');
    await js(`document.querySelector('.formulario .principal').focus(); dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })); new BroadcastChannel('raiz').postMessage('cambio');`);
    await espera(250);
    assert.equal(await js(`return document.querySelector('#c-nombre').value`), 'Caminar');
  });

  await paso('cada semana guarda su borrador de revisión', async () => {
    await fijarFecha('2026-03-10T12:00:00'); // Martes: toca la semana anterior.
    await abrir('#revision');
    await escribir('#r-funciono', 'a medias');
    await fijarFecha('2026-03-11T12:00:00');
    await abrir('#revision');
    assert.equal(await js(`return document.querySelector('#r-funciono').value`), '');
    await escribir('#r-funciono', 'otra');
    await abrir('#revision');
    assert.match(await texto('.recado'), /Dejaste a medias la del 2 al 8 de marzo/);
    await clic('.recado a');
    await hasta(`document.querySelector('#r-funciono').value === 'a medias'`);
    await foto('42-revision');
    await clic('.formulario .principal');
    await hasta(`location.hash === '#arbol'`);
    await abrir('#revision');
    assert.equal(await js(`return document.querySelector('#r-funciono').value`), 'otra');
  });

  await paso('atrasar el corte del día no esconde el hábito recién creado', async () => {
    await fijarFecha('2026-03-12T05:00:00');
    await abrir();
    await js(`const D = await import('./js/dominio.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
      await e.guardarHabito(D.crearHabito(IDEAS.ingles, { id: 'ingles', hoy: e.hoy(), ranura: 3 })); await e.marcar('ingles', e.hoy(), 'minimo'); await e.cambiarCorte(6);`);
    await abrir('#arbol');
    assert.equal(await js(`return document.querySelectorAll('.rama').length`), 4);
    await ver('#hoy');
    assert.match(await texto('h1'), /11 de marzo/);
    assert.ok(await js(`return document.querySelector('#minimo-ingles').ariaPressed === 'true'`));
  });

  await paso('si no se puede guardar, lo dice; y se recupera si la conexión se cierra', async () => {
    await js(`const real = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('lleno', 'QuotaExceededError'); };
      const l = document.querySelector('#linea'); l.value = 'x'; l.dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r, 150)); IDBObjectStore.prototype.put = real;`);
    assert.match(await texto('.mensaje'), /No se pudo guardar lo último/);
    errores.splice(0, errores.length, ...errores.filter((e) => !/No se pudo guardar/.test(e)));
    await js(`const real = IDBDatabase.prototype.transaction; let veces = 0;
      IDBDatabase.prototype.transaction = function (...a) { if (!veces++) this.close(); return real.apply(this, a); };
      const e = await import('./js/estado.js'); await e.escribirLinea('2026-03-11', 'recuperada'); IDBDatabase.prototype.transaction = real;`);
    await abrir();
    assert.equal(await js(`return document.querySelector('#linea').value`), 'recuperada');
  });

  await paso('el tema claro no destella oscuro al abrir', async () => {
    await js(`const e = await import('./js/estado.js'); await e.ajustar('tema', 'claro'); (await import('./js/vistas/ajustes.js')).aplicarTema();`);
    await abrir();
    assert.equal(await js(`return document.querySelector('meta[name=theme-color]').content`), '#e9ecea');
    assert.equal(await js(`return localStorage.getItem('raiz-tema')`), 'claro');
  });
}

/** La copia en una carpeta. El selector y el permiso son del sistema: se sustituyen, pero se escribe en un directorio real del navegador. */
/** Errores que se vieron usando la app como en un día cualquiera. */
async function detalles() {
  const PANTALLAS = ['#hoy', '#hoy?dia=2026-12-01', '#arbol', '#arbol?ejemplo=1', '#patrones', '#patrones?ver=mes', '#revision', '#ajustes', '#cuaderno', '#habito/nuevo', '#habito/x', '#rama/x', '#momento/x'];
  const importar = (copia) => js(`const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(JSON.stringify(copia))}], 'c.json'));
    const i = document.querySelector('#archivo'); i.files = d.files; i.dispatchEvent(new Event('change'));`);
  const habitos = () => js(`return (await import('./js/estado.js')).datos.habitos`);
  const vaciar = () => js(`await (await import('./js/estado.js')).reemplazar({ habitos: [], registros: [], revisiones: [], lineas: [] });`);
  await fijarFecha('2026-12-27T12:00:00'); // domingo

  await paso('vacía, todas las pantallas dicen algo y ninguna se rompe', async () => {
    await abrir();
    for (const hash of PANTALLAS) {
      await ver(hash);
      assert.ok((await texto('h1')).trim(), hash);
      await sinDesborde(hash);
    }
    await ver('#hoy');
    await ver('#rama/%E0%A4%A');
    assert.match(await texto('h1'), /Esa rama ya no existe/, 'un enlace roto no congela la pantalla');
  });

  await paso('el toque doble en Crear hábito crea uno solo', async () => {
    await ver('#habito/nuevo?idea=leer');
    await js(`const b = document.querySelector('.formulario .principal'); b.click(); b.click();`);
    await hasta(`document.querySelector('.habito')`);
    await espera(200);
    assert.equal((await habitos()).length, 1);
  });

  await paso('un mensaje no se queda tapando la pantalla siguiente; «Deshacer» sí espera', async () => {
    assert.match(await texto('#mensajes'), /ya tiene su rama/, 'se ve al llegar');
    await espera(300);
    await ver('#momento/' + (await habitos())[0].id);
    assert.equal(await texto('#mensajes'), '');
    await ver('#hoy');
    await clic('.opcion.no');
    await hasta(`document.querySelector('.opcion.no[aria-pressed=true]')`);
    await espera(500);
    await clic('.opcion.no');
    await hasta(`document.querySelector('#mensajes button')`);
    await espera(500);
    await ver('#arbol');
    assert.match(await texto('#mensajes'), /Marca borrada\. *\n*Deshacer/);
  });

  await paso('un momento se puede parar por error y seguir; al terminar deja escribir la nota', async () => {
    const [{ id }] = await habitos();
    await ver('#momento/' + id);
    await clic('#empezar');
    await hasta(`document.querySelector('#parar')`);
    await clic('#parar');
    assert.match(await texto('.zona-momento'), /^¿Hasta dónde llegaste\?/);
    await clic('#seguir');
    assert.match(await texto('.falta'), /Quedan 5 minutos/);
    await fijarFecha('2026-12-27T12:06:00');
    await abrir('#momento/' + id);
    assert.equal(await js(`return document.querySelector('#seguir')`), null, 'ya terminó: no hay qué seguir');
    await clic('#fue-completo');
    await hasta(`document.querySelector('.opcion.completo[aria-pressed=true]')`);
    assert.equal(await js(`return Boolean(document.querySelector('article.habito .campo-nota'))`), true);
  });

  await paso('la hoja nace en colores de hoja, sin pasar por amarillo', async () => {
    await clic('.opcion.minimo');
    await hasta(`document.querySelector('.hoja.nueva')`);
    const tonos = await js(`const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); const r = []; const fin = performance.now() + 1300;
      while (performance.now() < fin) { c.fillStyle = getComputedStyle(document.querySelector('.hoja.nueva')).fill; c.fillRect(0, 0, 1, 1); r.push([...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]); await new Promise((ok) => setTimeout(ok, 30)); } return r;`);
    assert.ok(tonos.length > 10);
    for (const [r, g, b] of tonos) assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 80, `color chillón: ${r}, ${g}, ${b}`);
  });

  await paso('un hábito de domingos manda a marcar el domingo pasado, no ayer', async () => {
    await vaciar();
    await js(`const e = await import('./js/estado.js'); const D = await import('./js/dominio.js');
      await e.guardarHabito(D.crearHabito({ nombre: 'Llamar', si: 'desayuno', entonces: 'llamo', minima: 'un audio', completa: 'una llamada', porque: '', dias: [0], umbral: 2 }, { id: 'dom', hoy: '2026-11-29', ranura: 0 }));
      await e.marcar('dom', '2026-12-06', 'completo');`);
    await abrir();
    assert.match(await texto('.aviso'), /¿Sí lo hiciste\? Marcar el domingo 20 de diciembre/);
    await clic('.aviso a');
    await hasta(`location.hash === '#hoy?dia=2026-12-20' && document.querySelector('.opcion.no')`);
    await clic('.opcion.no');
    await hasta(`document.querySelector('.opcion.no[aria-pressed=true]')`);
    await ver('#hoy');
    assert.doesNotMatch(await texto('.aviso'), /Sí lo hiciste/, 'ya respondió ese día');
  });

  await paso('«Estuve fuera» con toque doble se deshace entero', async () => {
    await vaciar();
    await js(`const e = await import('./js/estado.js'); const D = await import('./js/dominio.js');
      for (const id of ['a', 'b']) { await e.guardarHabito(D.crearHabito({ nombre: id, si: 's', entonces: 'e', minima: 'm', completa: 'c', porque: '', dias: null, umbral: 2 }, { id, hoy: '2026-12-01', ranura: id === 'a' ? 0 : 1 })); await e.marcar(id, '2026-12-10', 'completo'); }`);
    await abrir();
    await js(`const b = document.querySelector('#estuve-fuera'); b.click(); b.click();`);
    await hasta(`document.querySelector('#mensajes button')`);
    await espera(200);
    assert.deepEqual((await habitos()).map((x) => x.pausas.length), [1, 1]);
    await clic('#mensajes button');
    await hasta(`document.querySelector('#estuve-fuera')`);
    assert.deepEqual((await habitos()).map((x) => x.pausas.length), [0, 0]);
  });

  await paso('una rama que aún no da hojas no se llama seca', async () => {
    await js(`const e = await import('./js/estado.js'); await e.marcar('b', '2026-12-10', null);`);
    await ver('#arbol');
    assert.match(await texto('.ramas'), /b\s+aún sin hojas/);
    await ver('#rama/b');
    assert.match(await texto('.pie-escena'), /^Aún sin hojas$/);
  });

  await paso('una copia sin plan abre en todas las pantallas, y no pide otra copia enseguida', async () => {
    await vaciar();
    await abrir('#ajustes');
    await importar({ app: 'raiz', version: 1, exportado: '2026-12-26T15:00:00.000Z', habitos: [{ id: 'x', nombre: 'Viejo', creado: '2026-12-01' }],
      registros: [{ habito: 'x', fecha: '2026-12-02', estado: 'completo' }] });
    await hasta(`document.querySelector('#mensajes').textContent.includes('Copia importada')`);
    assert.match(await texto(), /La última es del sábado 26 de diciembre de 2026/);
    for (const hash of PANTALLAS) {
      await ver(hash);
      assert.ok((await texto('h1')).trim(), hash);
    }
    assert.match(await texto('.accion'), /^Viejo\.$/);
    await ver('#hoy');
    assert.doesNotMatch(await texto('.lista'), /aún no tiene copia|Si ,/);
  });
}

async function carpeta() {
  const dir = (d) => `(await navigator.storage.getDirectory()).getDirectoryHandle('${d}', { create: true })`;
  const leerDe = (d, a = 'raiz-copia.json') => js(`try { return await (await (await (await ${dir(d)}).getFileHandle('${a}')).getFile()).text(); } catch { return ''; }`);
  const ponerEn = (d, a, t) => js(`const w = await (await (await ${dir(d)}).getFileHandle('${a}', { create: true })).createWritable(); await w.write(${JSON.stringify(t)}); await w.close();`);
  const listar = (d) => js(`const s = []; for await (const k of (await ${dir(d)}).keys()) s.push(k); return s.sort();`);
  const elegira = (d) => js(`window.showDirectoryPicker = async () => ${dir(d)};`);
  const hastaCopia = async (condicion, que, d = 'copias') => {
    for (let i = 0; i < 100; i++) { const t = await leerDe(d); if (t && condicion(JSON.parse(t))) return; await espera(50); }
    throw new Error(`La copia no llegó: ${que}`);
  };
  /** Simula que Android olvidó el permiso. `da` es lo que se responde al volver a pedirlo. */
  let guion;
  const olvidarPermiso = async (da = 'granted') => {
    if (guion) await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: guion });
    ({ identifier: guion } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if (globalThis.FileSystemHandle) { // about:blank no lo tiene.
      globalThis.respuesta = '${da}'; let permiso = 'prompt'; FileSystemHandle.prototype.queryPermission = async () => permiso; FileSystemHandle.prototype.requestPermission = async () => (permiso = respuesta); }` }));
  };
  const mensaje = (t) => hasta(`document.querySelector('.mensaje')?.innerText.includes(${JSON.stringify(t)})`);
  const aviso = `document.querySelector('.lista [data-carpeta] .recado')`;

  await fijarFecha('2026-03-04T20:00:00');
  await abrir();
  await js(`const D = await import('./js/dominio.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
    const habitos = ['leer', 'entrenar', 'estudiar'].map((k, i) => D.crearHabito(IDEAS[k], { id: k, hoy: '2026-03-02', ranura: i }));
    await e.reemplazar({ habitos, registros: habitos.map((x) => ({ clave: D.clave(x.id, '2026-03-03'), habito: x.id, fecha: '2026-03-03', estado: 'minimo', nota: '', hecho: x.minima, editado: 1 })), revisiones: [], lineas: [] });`);
  await abrir('#ajustes');

  await paso('sin carpeta no cambia nada, y cancelar el selector tampoco', async () => {
    assert.match(await texto('[data-carpeta=ajustes]'), /Syncthing/);
    await js(`document.querySelector('[data-carpeta]').scrollIntoView({ block: 'center' })`);
    await foto('50-carpeta-sin-elegir');
    await js(`window.showDirectoryPicker = async () => { throw new DOMException('cancelado', 'AbortError'); }`);
    await clic('#elegir-carpeta');
    await mensaje('No quedó ninguna carpeta');
    assert.ok(await js(`return Boolean(document.querySelector('#elegir-carpeta')) && !document.querySelector('#soltar-carpeta')`));
  });

  await paso('al elegirla queda un archivo que se entiende, y lo ajeno no se toca', async () => {
    await ponerEn('copias', 'ajeno.txt', 'no tocar');
    await elegira('copias');
    await clic('#elegir-carpeta');
    await mensaje('Listo: raiz-copia.json');
    assert.deepEqual(await listar('copias'), ['ajeno.txt', 'raiz-copia.json']);
    assert.equal(await leerDe('copias', 'ajeno.txt'), 'no tocar');
    const c = JSON.parse(await leerDe('copias'));
    assert.deepEqual([c.registros[0].dia, c.registros.length, c.habitos.length], ['martes 3 de marzo de 2026', 3, 3]);
    assert.match(c.registros.find((r) => r.nombre === 'Leer').respuesta, /^Mínimo: 2 páginas$/);
    assert.match(await texto('[data-carpeta=ajustes]'), /Carpeta: copias\. Está al día\. Última copia: hoy a las 20:0\d/);
    assert.match(await texto('[data-carpeta=ultima]'), /^La última es del miércoles 4 de marzo de 2026\.$/);
    await js(`document.querySelector('[data-carpeta]').scrollIntoView({ block: 'center' })`);
    await foto('51-carpeta-al-dia');
  });

  await paso('lo que escribes llega solo: marca, nota, línea y revisión a medias', async () => {
    await ver('#hoy');
    await clic('#completo-leer');
    await hasta(`document.querySelector('#nota-leer')`);
    await escribir('#nota-leer', 'en el bus');
    await escribir('#linea', 'Llovió toda la tarde');
    await hastaCopia((c) => c.lineas[0]?.texto === 'Llovió toda la tarde' && c.registros.some((r) => r.nota === 'en el bus' && r.respuesta === 'Completo: 10 páginas'), 'marca, nota y línea');
    await ver('#revision');
    await escribir('#r-funciono', 'leer temprano');
    await hastaCopia((c) => c.revisionesAMedias[0]?.funciono === 'leer temprano', 'revisión a medias');
    await ver('#hoy');
    assert.equal(await js(`return ${aviso}`), null, 'sin nada pendiente, Hoy no dice nada');
  });

  await paso('al salir de la app se copia de una vez, sin esperar', async () => {
    await escribir('#linea', 'Justo antes de salir');
    const t = Date.now();
    await js(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));`);
    await hastaCopia((c) => c.lineas[0].texto === 'Justo antes de salir', 'al salir');
    assert.ok(Date.now() - t < 1200, `tardó ${Date.now() - t} ms`);
  });

  await paso('si Android olvida el permiso, el aviso no mueve los botones y un toque la pone al día', async () => {
    await olvidarPermiso();
    await abrir('#hoy');
    assert.equal(await js(`return ${aviso}`), null, 'nada pendiente: no pide nada');
    await clic('#minimo-entrenar');
    await hasta(`document.querySelector('#minimo-entrenar[aria-pressed=true]')`);
    const altura = () => js(`return document.querySelector('#minimo-estudiar').getBoundingClientRect().top + scrollY`); // En la página, no en la pantalla: enfocar la desplaza.
    const antes = await altura();
    await js(`document.querySelector('#linea').focus()`);
    await escribir('#linea', 'Sin permiso todavía');
    await hasta(aviso);
    assert.equal(await altura(), antes);
    assert.equal(await js(`return document.activeElement.id`), 'linea', 'no interrumpe lo que se escribe');
    assert.ok(!(await leerDe('copias')).includes('Sin permiso todavía'));
    await js(`document.activeElement.blur(); scrollTo(0, document.body.scrollHeight)`);
    await foto('52-carpeta-pendiente');
    await clic('#copiar-carpeta');
    await hastaCopia((c) => c.lineas[0].texto === 'Sin permiso todavía' && c.registros.some((r) => r.habito === 'entrenar' && r.fecha === '2026-03-04'), 'al dar permiso');
    await hasta(`!${aviso}`);
    await escribir('#linea', 'Ya va sola otra vez');
    await hastaCopia((c) => c.lineas[0].texto === 'Ya va sola otra vez', 'con el permiso renovado');
  });

  await paso('lo que quedó sin copiar se dice arriba al volver a entrar; negar el permiso no pierde nada', async () => {
    await olvidarPermiso('denied');
    await abrir('#hoy');
    await escribir('#linea', 'Quedó pendiente');
    await hasta(aviso);
    await abrir('#hoy');
    await hasta(aviso);
    assert.ok(await js(`return document.querySelector('.lista').firstElementChild.matches('[data-carpeta]')`));
    assert.equal(await js(`return document.querySelectorAll('.lista [data-carpeta]').length`), 1);
    await foto('53-carpeta-arriba');
    await clic('#copiar-carpeta');
    await hasta(`${aviso}?.innerText.includes('Sin permiso no puedo copiar')`);
    assert.equal(await js(`return document.querySelector('#linea').value`), 'Quedó pendiente');
    await js(`respuesta = 'granted'`);
    await clic('#copiar-carpeta');
    await hastaCopia((c) => c.lineas[0].texto === 'Quedó pendiente', 'al permitir después');
  });

  await paso('no pisa la copia de otro aparato; al elegirla de nuevo la conserva', async () => {
    const ajena = JSON.stringify({ app: 'raiz', version: 1, dispositivo: 'otro', habitos: [], registros: [] });
    await ponerEn('copias', 'raiz-copia.json', ajena);
    await escribir('#linea', 'No debe pisar');
    await hasta(`${aviso}?.innerText.includes('otro aparato')`);
    assert.equal(await leerDe('copias'), ajena);
    await ver('#ajustes');
    await elegira('copias');
    await clic('#elegir-carpeta');
    await hastaCopia((c) => c.lineas?.[0]?.texto === 'No debe pisar', 'al elegirla de nuevo');
    const anterior = (await listar('copias')).find((x) => x.startsWith('raiz-copia-anterior-'));
    assert.equal(await leerDe('copias', anterior), ajena);
  });

  await paso('si la carpeta desaparece lo dice, y elegir otra lo arregla', async () => {
    await js(`await (await navigator.storage.getDirectory()).removeEntry('copias', { recursive: true })`);
    await ver('#hoy');
    await escribir('#linea', 'Sin carpeta');
    await hasta(`${aviso}?.innerText.includes('No encuentro la carpeta')`);
    await clic('.lista [data-carpeta] a');
    await hasta(`document.querySelector('#elegir-carpeta')`);
    await elegira('nuevas');
    await clic('#elegir-carpeta');
    await hastaCopia((c) => c.lineas[0].texto === 'Sin carpeta', 'en la carpeta nueva', 'nuevas');
  });

  await paso('dejar de copiar no borra el archivo ni sigue escribiendo', async () => {
    const antes = await leerDe('nuevas');
    await clic('#soltar-carpeta');
    await hasta(`!document.querySelector('#soltar-carpeta')`);
    await ver('#hoy');
    await escribir('#linea', 'Esto ya no sale');
    await espera(2000);
    assert.equal(await leerDe('nuevas'), antes);
    assert.equal(await js(`return ${aviso}`), null);
  });

  await paso('el archivo de la carpeta sirve para recuperar todo', async () => {
    const guardada = JSON.parse(await leerDe('nuevas'));
    await js(`const e = await import('./js/estado.js'); await e.reemplazar({ habitos: [], registros: [], revisiones: [], lineas: [] });`);
    await ver('#ajustes');
    await js(`const d = new DataTransfer(); d.items.add(await (await (await ${dir('nuevas')}).getFileHandle('raiz-copia.json')).getFile());
      const i = document.querySelector('#archivo'); i.files = d.files; i.dispatchEvent(new Event('change'));`);
    await mensaje('Copia importada: 3 hábitos');
    assert.deepEqual(await js(`const { datos } = await import('./js/estado.js'); return [datos.habitos.length, datos.registros.length, datos.lineas[0].texto]`),
      [3, guardada.registros.length, 'Sin carpeta']);
  });

  await paso('sin internet también copia', async () => {
    await elegira('nuevas');
    await clic('#elegir-carpeta');
    await mensaje('Listo: raiz-copia.json');
    await js(`await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 20));`);
    servidor.closeAllConnections();
    await new Promise((r) => servidor.close(r));
    servidor = null;
    await abrir('#hoy');
    await escribir('#linea', 'En modo avión');
    await hasta(aviso);
    await js(`respuesta = 'granted'`);
    await clic('#copiar-carpeta');
    await hastaCopia((c) => c.lineas[0].texto === 'En modo avión', 'sin red', 'nuevas');
  });
}

/** Con el dedo y el teclado de verdad: `.click()` no nota si algo tapa o mueve lo que se toca. */
async function toques() {
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  const caja = (selector) => js(`const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, arriba: r.top, abajo: r.bottom };`);
  /** Lo que está encima en el centro del elemento es él mismo: nada lo tapa. */
  const seVe = (selector) => js(`const e = document.querySelector('${selector}'), r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));`);
  const tocar = async (selector) => {
    assert.ok(await seVe(selector), `antes de tocarlo, ${selector} ya estaba tapado: ${JSON.stringify(await js(`const e = document.querySelector('${selector}'), r = e.getBoundingClientRect(); return [r.top, r.bottom, scrollY, innerHeight, document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.outerHTML.slice(0, 80)]`))}`);
    const { x, y } = await caja(selector);
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await espera(250);
  };
  const teclear = async (frase) => { await cdp('Input.insertText', { text: frase }); await espera(100); };
  const tecla = async (key, code) => {
    for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
    await espera(60);
  };
  /** Deja el elemento a `y` píxeles del borde de arriba, justo donde se pone el árbol fijo. */
  const subirHasta = async (selector, y) => { await js(`scrollBy(0, document.querySelector('${selector}').getBoundingClientRect().top - ${y})`); await espera(100); };
  const nombres = ['a', 'b', 'c', 'd'];
  const sembrar = async () => {
    await fijarFecha('2026-03-20T12:00:00');
    await abrir();
    await js(`const D = await import('./js/dominio.js'); const { IDEAS } = await import('./js/ideas.js'); const e = await import('./js/estado.js');
      const habito = (id, ranura, creado) => ({ ...D.crearHabito(IDEAS.leer, { id, hoy: creado, ranura }), nombre: 'Rama ' + id, umbral: 7 });
      const reg = (h, fecha) => ({ clave: D.clave(h, fecha), habito: h, fecha, estado: 'completo', nota: '', editado: 1 });
      await e.reemplazar({ habitos: [habito('a', 0, '2026-03-01'), habito('b', 1, '2026-03-05'), habito('c', 2, '2026-03-15'), habito('d', 3, '2026-03-15')],
        registros: [...['02', '03', '10', '18'].map((d) => reg('a', '2026-03-' + d)), reg('b', '2026-03-06'), reg('b', '2026-03-12'), reg('c', '2026-03-16')],
        revisiones: [], lineas: [] });
      await e.ajustar('posponerRespaldo', '2027-01-01');`);
    await abrir('#hoy');
    await espera(200); // Que termine de acomodarse antes de desplazarla.
  };

  /** Escribe en `campo`, sube hasta que `opcion` quede donde se fija el árbol y la toca. */
  const escribirYTocar = async (alto, campo, opcion) => {
    await pantalla(390, 844);
    await sembrar();
    if (campo.startsWith('#nota-')) await tocar('#completo-a');
    await subirHasta(campo, 500);
    await tocar(campo);
    await pantalla(390, alto); // Con el teclado abierto, la pantalla es más baja.
    await teclear('una nota');
    await subirHasta(opcion, 20);
    const antes = (await caja(opcion)).arriba;
    // Sin esto la prueba no probaría nada: la opción tiene que estar donde se fija el árbol.
    assert.ok(antes < 150, `no se pudo subir ${opcion} hasta la zona del árbol: quedó en ${antes}`);
    await tocar(opcion);
    assert.equal(await js(`return document.querySelector('${opcion}').getAttribute('aria-pressed')`), 'true', `el toque en ${opcion} no quedó marcado`);
    assert.ok(await seVe(opcion), `algo tapa ${opcion} después de tocarla`);
    assert.ok(Math.abs((await caja(opcion)).arriba - antes) <= 1, `${opcion} se movió al tocarla`);
    assert.equal(await js(`return document.querySelector('${campo}').value`), 'una nota');
    await pantalla(390, 844); // Se cierra el teclado.
    await espera(150);
    assert.ok(await seVe(opcion), `al cerrarse el teclado, algo tapa ${opcion}`);
  };

  for (const [alto, como] of [[844, 'sin teclado en pantalla'], [500, 'con el teclado abierto']]) {
    await paso(`después de escribir en una nota, el árbol no tapa la opción tocada (${como})`, async () => {
      await escribirYTocar(alto, '#nota-a', '#minimo-a');
      await foto(`60-nota-${alto}`);
    });
    await paso(`después de escribir la línea del día, el árbol no tapa la opción tocada (${como})`, () => escribirYTocar(alto, '#linea', '#minimo-b'));
  }

  await paso('al marcar una rama pendiente justo bajo el árbol, la opción no se mete debajo', async () => {
    await pantalla(390, 844);
    await sembrar();
    // Al marcar se van la frase del plan y el aviso: sin compensarlo, los botones suben bajo el árbol.
    await subirHasta('#minimo-b', 310);
    const antes = (await caja('#minimo-b')).arriba;
    await tocar('#minimo-b');
    assert.ok(await seVe('#minimo-b'), 'el árbol tapa la opción que se acaba de tocar');
    assert.ok(Math.abs((await caja('#minimo-b')).arriba - antes) <= 1, 'la opción se movió bajo el dedo');
    await espera(500); // Más seguido contaría como toque doble.
    await tocar('#minimo-b'); // Y al quitar la marca, igual.
    assert.equal(await js(`return document.querySelector('#minimo-b').getAttribute('aria-pressed')`), 'false');
    assert.ok(Math.abs((await caja('#minimo-b')).arriba - antes) <= 1, 'al desmarcar, la opción se movió');
  });

  await paso('al salir del campo, lo escrito no queda debajo del árbol', async () => {
    await pantalla(390, 844);
    await sembrar();
    await tocar('#completo-a');
    await subirHasta('#nota-a', 500);
    await tocar('#nota-a');
    await pantalla(390, 500);
    await teclear('una nota');
    await subirHasta('#nota-a', 40);
    assert.ok((await caja('#nota-a')).arriba < 150, 'el campo quedó donde se fija el árbol');
    await js(`document.activeElement.blur()`); // La tecla «listo» del teclado.
    await espera(150);
    assert.ok(await seVe('#nota-a'));
    await pantalla(390, 844);
  });

  await paso('al volver arriba, el árbol se queda fijo otra vez como siempre', async () => {
    const fijo = () => js(`const r = document.querySelector('.escena').getBoundingClientRect(); return r.bottom > 150`);
    await js(`scrollTo(0, 0)`);
    await espera(150);
    await subirHasta('#minimo-c', 20);
    assert.ok(await fijo(), 'el árbol ya no acompaña al bajar');
    await abrir('#hoy');
    await subirHasta('#minimo-c', 20);
    assert.ok(await fijo(), 'sin escribir, el árbol se fija');
  });

  await paso('el campo de «Una línea de hoy» no toca su título, ni al escribir', async () => {
    for (const [ancho, hash] of [[390, '#hoy'], [320, '#hoy'], [390, '#hoy?dia=2026-03-19'], [1200, '#hoy']]) {
      await pantalla(ancho, 844, ancho < 900);
      await sembrar();
      await ver(hash);
      await subirHasta('#linea', 500);
      await tocar('#linea');
      const aire = await js(`const c = document.querySelector('#linea'), s = getComputedStyle(c);
        const marco = s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
        return { marco, libre: c.getBoundingClientRect().top - marco - document.querySelector('.linea-dia label').getBoundingClientRect().bottom };`);
      assert.ok(aire.marco > 0, 'el campo enfocado muestra su borde');
      assert.ok(aire.libre >= 3, `en ${hash} a ${ancho} px el borde queda a ${aire.libre} px del título`);
      await foto(`61-linea-${ancho}`);
    }
    await pantalla(390, 844);
  });

  const lista = () => js(`return [...document.querySelectorAll('.ramas .rama')].map((b) => b.querySelector('span').textContent + ': ' + b.querySelector('small').textContent.split(',')[0])`);
  const HOY = ['Rama a: 4 hojas', 'Rama b: 2 hojas', 'Rama c: 1 hoja', 'Rama d: aún sin hojas'];
  // La barra cuenta días desde la primera rama (1 de marzo): 9 es el 10 de marzo.
  const DIEZ = ['Rama a: 3 hojas', 'Rama b: 1 hoja', 'Rama c: aún no existía', 'Rama d: aún no existía'];
  const PRIMERO = ['Rama a: aún sin hojas', 'Rama b: aún no existía', 'Rama c: aún no existía', 'Rama d: aún no existía'];
  const irAlDia = async (dia) => {
    await js(`document.querySelector('#tiempo').focus()`);
    await tecla('Home', 36);
    for (let i = 0; i < dia; i++) await tecla('ArrowRight', 39);
  };

  await paso('en Árbol, la lista de ramas cuenta lo que había en la fecha de la barra', async () => {
    await sembrar();
    await ver('#arbol');
    assert.deepEqual(await lista(), HOY);
    await irAlDia(9);
    assert.match(await texto('.pie-escena'), /: 4 hojas$/);
    assert.deepEqual(await lista(), DIEZ);
    // Lo mismo que describe el dibujo: hojas y estado de cada rama.
    const dibujo = await js(`return document.querySelector('.arbol').getAttribute('aria-label')`);
    for (const fila of await js(`return [...document.querySelectorAll('.rama:not(:disabled)')].map((b) => b.querySelector('span').textContent + ': ' + b.querySelector('small').textContent)`)) assert.ok(dibujo.includes(fila), `${fila} no está en: ${dibujo}`);
    await foto('62-arbol-pasado');
    await irAlDia(0);
    assert.deepEqual(await lista(), PRIMERO);
    await tecla('End', 35);
    assert.deepEqual(await lista(), HOY);
    // Arrastrando con el dedo hasta el principio.
    await js(`document.querySelector('#tiempo').scrollIntoView({ block: 'center' })`);
    const r = await js(`const r = document.querySelector('#tiempo').getBoundingClientRect(); return { izq: r.left, der: r.right, y: r.y + r.height / 2 };`);
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.der - 8, y: r.y }] });
    for (let i = 1; i <= 10; i++) await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.der - 8 - (r.der - r.izq) * i / 10, y: r.y }] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await espera(150);
    assert.deepEqual(await lista(), PRIMERO);
  });

  await paso('al ver cómo creció, la lista termina con los números de hoy', async () => {
    await clic('#crecer');
    await espera(250);
    assert.notDeepEqual(await lista(), HOY);
    await hasta(`document.querySelector('#crecer').getAttribute('aria-label') === 'Ver cómo creció'`);
    assert.deepEqual(await lista(), HOY);
  });

  await paso('una rama elegida que aún no existía en esa fecha no apaga el árbol entero', async () => {
    await clic('.rama:nth-of-type(2)');
    assert.equal(await js(`return document.querySelectorAll('.rama[aria-pressed=true]').length`), 1);
    await irAlDia(0);
    assert.equal(await js(`return document.querySelectorAll('.rama[aria-pressed=true], .arbol .apagada, .ver-rama').length`), 0);
  });
}

async function cerrar() {
  const cerrado = new Promise((r) => proceso.once('exit', r));
  enviar('Browser.close').catch(() => {}); // Chrome puede cerrarse sin alcanzar a responder.
  await Promise.race([cerrado, espera(4000)]);
  servidor?.closeAllConnections();
  servidor?.close();
  try { rmSync(temporal, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Windows a veces suelta tarde los archivos */ }
}
