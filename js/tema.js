// Se ejecuta antes de pintar: evita el destello oscuro de quien usa el tema claro.
// La copia del tema en localStorage es solo para esto; el dato vive con los demás.
globalThis.ponerTema = (tema) => {
  document.documentElement.dataset.tema = tema;
  const claro = tema === 'claro' || (tema === 'sistema' && matchMedia('(prefers-color-scheme: light)').matches);
  document.querySelector('meta[name="theme-color"]').content = claro ? '#e9ecea' : '#232728';
  try { localStorage.setItem('raiz-tema', tema); } catch { /* Sin almacenamiento, no pasa nada. */ }
};
try { globalThis.ponerTema(localStorage.getItem('raiz-tema') ?? 'oscuro'); } catch { /* Queda el oscuro. */ }
