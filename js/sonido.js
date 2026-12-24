// Una nota corta de madera por rama, hecha con el propio navegador (sin archivos).
// Viene apagado. La escala es pentatónica: cualquier combinación suena bien.
import { datos } from './estado.js';

const NOTAS = [261.6, 329.6, 392, 293.7, 440, 523.3, 587.3, 659.3];
let audio;

function golpe(frecuencia, cuando = 0, fuerza = 0.16) {
  try {
    audio ??= new AudioContext();
    audio.resume();
    const t = audio.currentTime + cuando;
    // Dos armónicos que se apagan rápido: el timbre de una marimba pequeña.
    for (const [veces, volumen, dura] of [[1, fuerza, 0.9], [3.9, fuerza * 0.25, 0.16]]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = frecuencia * veces;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volumen, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + dura + 0.05);
    }
  } catch { /* Sin audio disponible, la app sigue igual. */ }
}

export function tocarNota(ranura, estado) {
  if (datos.meta.sonido) golpe(NOTAS[ranura % NOTAS.length], 0, estado === 'completo' ? 0.18 : 0.1);
}
export function tocarFinal() {
  if (datos.meta.sonido) [261.6, 329.6, 440].forEach((f, i) => golpe(f, i * 0.22, 0.13));
}
export const tocarPrueba = () => golpe(NOTAS[2]);
