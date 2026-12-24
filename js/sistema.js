// Lo que depende del teléfono o del navegador: instalar, avisar, copias y permanencia.
import * as D from './dominio.js';
import { ajustar, cargar, datos, hoy } from './estado.js';
import { avisar } from './ui.js';

// ---------- Instalar ----------
let invitacion = null;
export const instalacion = {
  disponible: () => invitacion !== null,
  instalada: () => matchMedia('(display-mode: standalone)').matches,
  async pedir() {
    const i = invitacion;
    invitacion = null;
    await i?.prompt();
  },
  escuchar(alCambiar) {
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitacion = e; alCambiar(); });
    addEventListener('appinstalled', () => { invitacion = null; cuidarDatos(); alCambiar(); });
  },
};

/** Pide al navegador no borrar los datos cuando falte espacio. */
export const cuidarDatos = () => navigator.storage?.persist?.().catch(() => false);
export const datosCuidados = async () => Boolean(await navigator.storage?.persisted?.().catch(() => false));

// ---------- Avisos con la app cerrada (Android, app instalada) ----------
export async function estadoAvisos() {
  const registro = await navigator.serviceWorker?.getRegistration();
  if (!registro || !('periodicSync' in registro) || !('Notification' in globalThis)) return 'no-disponible';
  if (Notification.permission === 'denied') return 'bloqueado';
  const activos = await registro.periodicSync.getTags().catch(() => []);
  return activos.includes('raiz-avisos') && Notification.permission === 'granted' ? 'activo' : 'apagado';
}
export async function activarAvisos() {
  if ((await Notification.requestPermission()) !== 'granted') return;
  const registro = await navigator.serviceWorker.ready;
  try {
    await registro.periodicSync.register('raiz-avisos', { minInterval: 12 * 3600 * 1000 });
  } catch {
    avisar('El navegador solo lo permite con Raíz instalada. Instálala y vuelve a intentar.');
  }
}
export async function apagarAvisos() {
  await (await navigator.serviceWorker.ready).periodicSync.unregister('raiz-avisos');
}

// ---------- Copias ----------
export async function exportar() {
  await cargar(); // Por si otra ventana escribió algo.
  const copia = JSON.stringify(D.armarCopia(datos, new Date().toISOString()), null, 1);
  const url = URL.createObjectURL(new Blob([copia], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `raiz-${hoy()}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await ajustar('ultimoRespaldo', hoy());
  avisar(`Copia lista: raiz-${hoy()}.json, en tus descargas. Súbela a tu nube para no depender de este dispositivo.`, null, 8000);
}
