import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', raiz), 'utf8');
const lista = [...sw.match(/const ARCHIVOS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('el modo sin internet guarda todos los archivos de la app', () => {
  const enDisco = ['js', 'js/vistas', 'css', 'iconos'].flatMap((c) =>
    readdirSync(new URL(`${c}/`, raiz)).filter((f) => f.includes('.')).map((f) => `${c}/${f}`));
  for (const f of enDisco) assert.ok(lista.includes(f), `falta ${f} en sw.js`);
  for (const f of lista) assert.ok(f === './' || existsSync(new URL(f, raiz)), `${f} no existe`);
});

test('la app no llama a ningún servicio externo', () => {
  for (const f of lista.filter((x) => /\.(js|css|html)$/.test(x))) {
    const externas = readFileSync(new URL(f, raiz), 'utf8').replaceAll('http://www.w3.org/2000/svg', '').match(/https?:\/\/[^\s'"`]+/g);
    assert.equal(externas, null, `${f}: ${externas}`);
  }
});

test('las pantallas insertan con agregar() y llenar(), que descartan los vacíos', () => {
  // append y replaceChildren pintan «false» o «null» cuando un hijo opcional no va.
  for (const f of lista.filter((x) => x.endsWith('.js') && x !== 'js/ui.js')) {
    assert.doesNotMatch(readFileSync(new URL(f, raiz), 'utf8'), /\.(append|replaceChildren)\(/, f);
  }
});

test('la versión es la misma en los tres sitios', () => {
  const v = sw.match(/const VERSION = '([^']+)'/)[1];
  assert.equal(JSON.parse(readFileSync(new URL('package.json', raiz), 'utf8')).version, v);
  assert.equal(readFileSync(new URL('js/vistas/ajustes.js', raiz), 'utf8').match(/export const VERSION = '([^']+)'/)[1], v);
});

test('manifest instalable, con rutas relativas para GitHub Pages', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', raiz), 'utf8'));
  assert.ok(m.name && m.start_url.startsWith('./') && m.scope === './' && m.display === 'standalone');
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, raiz)));
});
