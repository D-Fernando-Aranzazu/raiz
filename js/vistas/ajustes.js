// Ajustes: hábitos en pausa, copias, avisos, corte del día y tema.
import * as D from '../dominio.js';
import { ajustar, cambiarCorte, cargar, corte, datos, guardarHabito, hoy as diaActual, reemplazar } from '../estado.js';
import { activarAvisos, apagarAvisos, cuidarDatos, datosCuidados, estadoAvisos, exportar, instalacion } from '../sistema.js';
import { tocarPrueba } from '../sonido.js';
import { avisar, h, icono, llenar, preguntar, unaVez } from '../ui.js';
import { cajaCarpeta } from './carpeta.js';

/** La misma de sw.js y package.json; una prueba lo vigila. */
export const VERSION = '2.2.1';

export const aplicarTema = () => globalThis.ponerTema(datos.meta.tema ?? 'oscuro');
const cuantos = (d) => `${d.habitos.length} ${d.habitos.length === 1 ? 'hábito' : 'hábitos'} y ${d.registros.length} ${d.registros.length === 1 ? 'día marcado' : 'días marcados'}`;

export function vistaAjustes({ repintar, origen }) {
  const hoy = diaActual();
  const pausados = datos.habitos.filter((x) => D.enPausa(x, hoy));

  const archivo = h('input', { type: 'file', id: 'archivo', accept: '.json,application/json', hidden: true, onchange: () => importar(archivo.files[0]) });
  async function importar(f) {
    if (!f) return;
    archivo.value = '';
    let copia;
    let guardada;
    try {
      const json = await f.text();
      copia = D.leerCopia(json);
      guardada = D.diaDeCopia(json);
    } catch (e) {
      return avisar(e.message, null, 8000);
    }
    await cargar(); // Por si otra ventana escribió algo.
    const respaldo = datos.meta.ultimoRespaldo ?? null;
    const previo = { habitos: datos.habitos, registros: datos.registros, revisiones: datos.revisiones, lineas: datos.lineas };
    let modo = 'reemplazar';
    if (datos.habitos.length) {
      modo = await preguntar('¿Qué hago con lo que ya tienes?', `La copia trae ${cuantos(copia)}. Aquí hay ${cuantos(datos)}.`, [
        { valor: 'combinar', texto: 'Combinar', principal: true }, { valor: 'reemplazar', texto: 'Reemplazar lo de aquí' }, { valor: '', texto: 'Cancelar' }]);
      if (!modo) return;
    }
    await reemplazar(modo === 'combinar' ? D.combinar(previo, copia) : copia);
    // Lo que acaba de entrar ya está a salvo en ese archivo: no hay que pedir otra copia enseguida.
    if (modo === 'reemplazar' && guardada && guardada <= hoy) await ajustar('ultimoRespaldo', guardada);
    cuidarDatos();
    repintar();
    const extra = copia.omitidos ? ` Se omitieron ${copia.omitidos} registros dañados.` : '';
    avisar(`Copia importada: ${cuantos(datos)}.${extra}`, {
      texto: 'Deshacer',
      pasajera: true, // Más tarde borraría también lo que se marque después de importar.
      hacer: async () => { await reemplazar(previo); await ajustar('ultimoRespaldo', respaldo); repintar(); },
    }, 15000);
  }

  const zonaAvisos = h('div', { class: 'zona' }, h('p', { class: 'nota' }, 'Comprobando…'));
  const pintarAvisos = async () => {
    const estado = await estadoAvisos();
    const boton = (texto, hacer) => h('button', { type: 'button', class: 'boton', onclick: async () => { await hacer(); pintarAvisos(); } }, texto);
    llenar(zonaAvisos, {
      activo: [h('p', {}, 'Activos. Android decide el momento; no hay hora fija.'), boton('Apagar avisos', apagarAvisos)],
      apagado: [h('p', {}, 'Un solo mensaje, sin sonido, cuando un hábito lleve días sin visita. Nada más.'), boton('Permitir avisos', activarAvisos)],
      bloqueado: [h('p', {}, 'Los bloqueaste en el navegador. Para usarlos, permite las notificaciones de esta página en sus ajustes.')],
      'no-disponible': [h('p', {}, 'Este navegador no avisa con la app cerrada. El aviso aparece en Hoy cuando la abras. En Android funciona con Chrome y Raíz instalada.')],
    }[estado]);
  };
  pintarAvisos();
  const cuidado = h('p', { class: 'nota' });
  datosCuidados().then((si) => { cuidado.textContent = si ? 'El navegador se comprometió a no borrar tus datos por falta de espacio.' : 'Si al dispositivo le falta espacio, el navegador podría borrar tus datos. Con Raíz instalada es mucho menos probable.'; });

  return {
    nodo: h('div', { class: 'pantalla texto' },
      h('header', { class: 'barra' }, h('a', { class: 'redondo volver', href: origen, 'aria-label': 'Volver' }, icono('atras')), h('h1', {}, 'Ajustes')),
      h('section', {}, h('h2', {}, 'Copia de tus datos'),
        h('p', {}, 'Todo vive en este dispositivo. Si se pierde o borras los datos del navegador, solo te salva una copia. ', cajaCarpeta('ultima')),
        h('div', { class: 'acciones' },
          h('button', { type: 'button', class: 'boton principal', id: 'exportar', disabled: !datos.habitos.length, onclick: unaVez(async () => { await exportar(); repintar(); }) }, 'Exportar copia'),
          h('button', { type: 'button', class: 'boton', id: 'importar', onclick: () => archivo.click() }, 'Importar copia'), archivo), cuidado),
      h('section', {}, h('h2', {}, 'Copia en una carpeta'), cajaCarpeta('ajustes')),
      pausados.length > 0 && h('section', {}, h('h2', {}, 'En pausa'), h('ul', { class: 'pausados' }, pausados.map((x) =>
        h('li', {}, h('a', { href: `#habito/${encodeURIComponent(x.id)}` }, x.nombre),
          h('button', { type: 'button', class: 'enlace', onclick: async () => { await guardarHabito(D.reanudar(x, hoy)); avisar(`${x.nombre} vuelve a tu lista.`); repintar(); } }, 'Reanudar'))))),
      h('section', {}, h('h2', {}, 'Avisos'), zonaAvisos),
      h('section', {}, h('h2', {}, 'Tu día termina a las'),
        h('p', {}, h('select', { id: 'corte', 'aria-label': 'Hora en que termina tu día', onchange: async (e) => { await cambiarCorte(Number(e.target.value)); repintar(); } },
          [[0, 'medianoche'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, `${n} a. m.`])].map(([v, t]) => h('option', { value: v, selected: v === corte() }, t)))),
        h('p', { class: 'nota' }, 'Si sales tarde de un turno, lo que marques antes de esa hora cuenta para el día anterior.')),
      h('section', {}, h('h2', {}, 'Tema'), h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Tema' },
        [['oscuro', 'Oscuro'], ['claro', 'Claro'], ['sistema', 'Sistema']].map(([v, t]) =>
          h('button', { type: 'button', id: `tema-${v}`, 'aria-pressed': String((datos.meta.tema ?? 'oscuro') === v), onclick: async () => { await ajustar('tema', v); aplicarTema(); repintar(); } }, t)))),
      h('section', {}, h('h2', {}, 'Sonido al marcar'),
        h('p', {}, 'Una nota corta de madera. Cada rama tiene la suya.'),
        h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Sonido' }, [[false, 'Apagado'], [true, 'Encendido']].map(([v, t]) =>
          h('button', { type: 'button', id: `sonido-${v}`, 'aria-pressed': String(Boolean(datos.meta.sonido) === v), onclick: async () => { await ajustar('sonido', v); if (v) tocarPrueba(); repintar(); } }, t)))),
      instalacion.disponible() && h('section', {}, h('h2', {}, 'Instalar'), h('button', { type: 'button', class: 'boton', onclick: async () => { await instalacion.pedir(); repintar(); } }, 'Poner en la pantalla de inicio')),
      h('p', { class: 'nota version' }, `Raíz ${VERSION}`)),
  };
}
