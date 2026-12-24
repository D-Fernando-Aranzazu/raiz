// Servidor local mínimo, sin dependencias: `npm run inicio`.
// Solo escucha en este computador (127.0.0.1).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

export function iniciar(puerto = 8530) {
  const servidor = createServer(async (req, res) => {
    try {
      const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const archivo = normalize(join(RAIZ, ruta.endsWith('/') ? `${ruta}index.html` : ruta));
      const visible = !archivo.slice(RAIZ.length).split(sep).some((p) => p.startsWith('.'));
      if (!archivo.startsWith(RAIZ) || !visible) throw new Error('fuera');
      const datos = await readFile(archivo);
      const tipo = TIPOS[extname(archivo)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-cache' }).end(datos);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado');
    }
  });
  return new Promise((ok, mal) => {
    servidor.once('error', mal);
    servidor.listen(puerto, '127.0.0.1', () => ok(servidor));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const puerto = Number(process.env.PUERTO) || 8530;
  try {
    await iniciar(puerto);
    console.log(`Raíz está en http://localhost:${puerto}  (cierra esta ventana para detenerla)`);
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `El puerto ${puerto} ya está en uso. Quizá Raíz ya está abierta: http://localhost:${puerto}` : e.message);
    process.exitCode = 1;
  }
}
