// Lo que se ve de la copia en una carpeta: el aviso en Hoy y su parte de Ajustes.
import { ARCHIVO, elegir, estado, puedeCarpeta, reactivar, soltar } from '../carpeta.js';
import { horaDe } from '../copia.js';
import { datos } from '../estado.js';
import { diaDe, fechaLarga, relativa } from '../fechas.js';
import { avisar, h } from '../ui.js';

let ocupada = false;
/** Corre una acción sin dejar que un segundo toque abra otro permiso encima. */
const con = (accion, listo) => async () => {
  if (ocupada) return;
  ocupada = true;
  try {
    const bien = await accion();
    if (bien) avisar(listo);
    else if (bien === null) avisar('No quedó ninguna carpeta elegida.');
  } catch (e) {
    console.warn('Copia en carpeta:', e);
    avisar('No se pudo usar esa carpeta. Prueba con otra.');
  } finally {
    ocupada = false;
  }
};
const boton = (id, texto, clase, accion) => h('button', { type: 'button', id, class: clase, onclick: accion }, texto);

function dibujarAviso(c) {
  if (!c.atrasada) return [];
  return [h('p', { class: 'recado' }, `${c.error || 'Hay cambios sin copiar en tu carpeta.'} `,
    // Sin permiso basta un toque; una falla se arregla en Ajustes.
    c.permiso ? h('a', { href: '#ajustes' }, 'Ir a Ajustes') : boton('copiar-carpeta', 'Copiar ahora', 'enlace', con(reactivar, 'Tu carpeta está al día.')))];
}

function dibujarAjustes(c) {
  if (!puedeCarpeta) return [h('p', {}, 'Este navegador no deja escribir en carpetas. En Android hace falta Chrome 132 o más nuevo.')];
  const listo = `Listo: ${ARCHIVO} está en la carpeta.`;
  if (!c.activa) {
    return [h('p', {}, `Elige una carpeta, por ejemplo una que Syncthing lleve a tu computador. Raíz mantiene ahí `, h('span', { class: 'entero' }, ARCHIVO), ', un archivo que se entiende al abrirlo, con todo lo que has escrito.'),
      h('p', { class: 'nota' }, 'Va sin cifrar. No borra nada de la carpeta ni trae cambios de ella.'),
      boton('elegir-carpeta', 'Elegir carpeta', 'boton', con(elegir, listo))];
  }
  const ultima = new Date(c.ultima);
  const cuando = c.ultima ? ` Última copia: ${relativa(diaDe(ultima), diaDe(new Date()))} a las ${horaDe(ultima)}.` : '';
  return [h('p', {}, h('strong', {}, `Carpeta: ${c.nombre}. `), c.error || (c.pendiente ? 'Hay cambios sin copiar.' : 'Está al día.'), cuando),
    h('p', { class: 'nota' }, 'Se copia sola mientras usas Raíz. En Android, Chrome olvida el permiso al cerrar la app: si queda algo sin copiar, en Hoy sale un botón. Tócalo y elige Permitir.'),
    h('div', { class: 'acciones' },
      boton('copiar-carpeta', 'Copiar ahora', 'boton', con(reactivar, 'Tu carpeta está al día.')),
      boton('elegir-carpeta', 'Cambiar carpeta', 'boton', con(elegir, listo)),
      boton('soltar-carpeta', 'Dejar de copiar', 'boton', con(soltar, 'Ya no se copia. El archivo se queda en la carpeta.')))];
}

/** La fecha de la última copia, a mano o en la carpeta. */
function dibujarUltima() {
  const u = datos.meta.ultimoRespaldo;
  return [u ? `La última es del ${fechaLarga(u, { anio: true })}.` : 'Aún no has guardado ninguna.'];
}

const DIBUJOS = { aviso: dibujarAviso, ajustes: dibujarAjustes, ultima: dibujarUltima };
const llenar = (caja) => caja.replaceChildren(...DIBUJOS[caja.dataset.carpeta](estado()));

/** Un espacio que se mantiene al día: 'aviso' en Hoy (vacío si no hace falta), 'ajustes' o 'ultima'. */
export function cajaCarpeta(cual) {
  const caja = cual === 'ultima' ? h('span', { 'data-carpeta': cual }) : h('div', { class: 'zona', 'data-carpeta': cual });
  llenar(caja);
  return caja;
}

/** Actualiza solo esos espacios: puede llegar mientras se escribe, y lo demás no debe moverse. */
export function refrescarCarpeta() {
  const foco = document.activeElement?.id;
  document.querySelectorAll('[data-carpeta]').forEach(llenar);
  if (foco && document.activeElement?.id !== foco) document.getElementById(foco)?.focus({ preventScroll: true });
}
