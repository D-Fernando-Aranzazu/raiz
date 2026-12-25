// Crear o editar un hábito. La frase "Si..., entonces..." es la parte central
// del formulario y no se puede guardar sin completarla.
import * as D from '../dominio.js';
import { datos, eliminarHabito, guardarHabito, hoy as diaActual, tieneRegistros } from '../estado.js';
import { SEMANA, inicialDia, nombreDia } from '../fechas.js';
import { IDEAS } from '../ideas.js';
import { avisar, h, icono } from '../ui.js';
import { cuidarDatos } from '../sistema.js';
import { listaIdeas } from './hoy.js';

const VACIO = { nombre: '', si: '', entonces: '', minima: '', completa: '', porque: '', dias: null, umbral: 2 };

export function vistaHabito({ id, parametros, ir }) {
  const hoy = diaActual();
  const actual = id === 'nuevo' ? null : datos.habitos.find((x) => x.id === id);
  if (id !== 'nuevo' && !actual) {
    return { nodo: h('div', { class: 'pantalla texto' }, h('h1', {}, 'Ese hábito ya no existe'), h('a', { class: 'boton', href: '#hoy' }, 'Ir a Hoy')) };
  }
  const b = actual ? { ...actual, dias: D.diasEn(actual, hoy) } : { ...VACIO, ...IDEAS[parametros.get('idea')] };
  let dias = b.dias ? [...b.dias] : null;
  const volver = actual ? `#rama/${encodeURIComponent(actual.id)}` : '#hoy';

  const campo = (nombre, props) => h(props.rows ? 'textarea' : 'input', {
    id: `c-${nombre}`, name: nombre, value: b[nombre] ?? '', maxlength: 200, autocomplete: 'off',
    'aria-describedby': `e-${nombre}`, ...props, class: `propio ${props.class ?? ''}`,
  });
  const error = (nombre) => h('span', { class: 'error', id: `e-${nombre}` });

  const pistaHora = h('p', { class: 'nota', hidden: true }, 'Eso parece una hora. Con turnos que cambian funciona mejor un momento: algo que ya haces todos los días.');
  const si = campo('si', { rows: 1, placeholder: 'termino de almorzar', oninput: (e) => { pistaHora.hidden = !D.pareceHora(e.target.value); } });
  pistaHora.hidden = !D.pareceHora(b.si);

  // Días: o "cuando pueda", o una selección.
  const plazo = h('select', { id: 'c-umbral', name: 'umbral' },
    [[2, '2 días'], [4, '4 días'], [7, 'una semana'], [14, 'dos semanas']].map(([v, t]) => h('option', { value: v, selected: v === b.umbral }, t)));
  const zonaPlazo = h('p', { class: 'plazo' }, h('label', { for: 'c-umbral' }, 'Avísame si pasan '), plazo, ' sin hacerlo.');
  const botonesDias = SEMANA.map((n) => h('button', {
    type: 'button', class: 'dia', 'aria-label': nombreDia(n),
    onclick: () => { dias = dias?.includes(n) ? dias.filter((d) => d !== n) : [...(dias ?? []), n]; pintarDias(); document.getElementById('e-dias').textContent = ''; },
  }, inicialDia(n)));
  const zonaDias = h('div', { class: 'dias', role: 'group', 'aria-label': 'Días' }, botonesDias);
  const modo = (valor, texto, alElegir) => h('label', { class: 'radio' },
    h('input', { type: 'radio', name: 'modo', value: valor, checked: (valor === 'libre') === (dias === null), onchange: alElegir }), texto);
  function pintarDias() {
    zonaDias.hidden = dias === null;
    zonaPlazo.hidden = dias !== null;
    botonesDias.forEach((x, i) => x.setAttribute('aria-pressed', String(Boolean(dias?.includes(SEMANA[i])))));
  }

  const formulario = h('form', { class: 'formulario', novalidate: true, onsubmit: guardar },
    h('div', { class: 'campo' }, h('label', { for: 'c-nombre' }, 'Nombre'), campo('nombre', { placeholder: 'Leer', maxlength: 40 }), error('nombre')),
    h('fieldset', { class: 'plan-editable' }, h('legend', {}, 'El plan'),
      h('div', { class: 'campo' }, h('label', { for: 'c-si' }, 'Si'), si, error('si')),
      h('div', { class: 'campo' }, h('label', { for: 'c-entonces' }, 'entonces'), campo('entonces', { rows: 1, placeholder: 'leo 2 páginas' }), error('entonces')),
      pistaHora,
      h('p', { class: 'nota' }, 'Engánchalo a algo que ya haces. Que empezar sea tan pequeño que no dé pereza.')),
    h('div', { class: 'campo' }, h('label', { for: 'c-minima' }, 'Mínimo, para un día malo'), campo('minima', { placeholder: '2 páginas' }), error('minima')),
    h('div', { class: 'campo' }, h('label', { for: 'c-completa' }, 'Completo, para un día normal'), campo('completa', { placeholder: '10 páginas' }), error('completa')),
    h('div', { class: 'campo' }, h('label', { for: 'c-porque' }, 'Para qué lo haces ', h('span', { class: 'opcional' }, '(si quieres)')),
      campo('porque', { rows: 1, placeholder: 'para que mis sobrinos me vean leer' }),
      h('span', { class: 'nota' }, 'Te lo recuerdo justo cuando lleves días sin hacerlo.')),
    h('fieldset', {}, h('legend', {}, 'Cuándo'),
      modo('libre', 'Cuando pueda', () => { dias = null; pintarDias(); }),
      modo('dias', 'Ciertos días', () => { dias ??= [1, 2, 3, 4, 5]; pintarDias(); }),
      zonaDias, zonaPlazo, error('dias')),
    h('div', { class: 'acciones' },
      h('button', { class: 'boton principal' }, actual ? 'Guardar cambios' : 'Crear hábito'),
      h('a', { class: 'boton', href: actual ? volver : '#hoy' }, 'Cancelar')),
    actual && otrasAcciones());
  pintarDias();
  // El error se va en cuanto se corrige, sin esperar a guardar otra vez.
  formulario.addEventListener('input', (e) => {
    const zona = document.getElementById(`e-${e.target.name}`);
    if (!zona?.textContent) return;
    zona.textContent = '';
    e.target.removeAttribute('aria-invalid');
  });
  const ideas = !actual && !parametros.has('idea') && datos.habitos.length > 0 && listaIdeas();

  function otrasAcciones() {
    const enPausa = D.enPausa(actual, hoy);
    return h('div', { class: 'otras' },
      h('button', {
        type: 'button', class: 'enlace', onclick: async () => {
          await guardarHabito(enPausa ? D.reanudar(actual, hoy) : D.pausar(actual, hoy));
          avisar(enPausa ? `${actual.nombre} vuelve a tu lista.` : `${actual.nombre} queda en pausa. Su rama se conserva tal como está.`);
          ir('#hoy');
        },
      }, enPausa ? 'Reanudar' : 'Poner en pausa'),
      !tieneRegistros(actual.id) && h('button', {
        type: 'button', class: 'enlace suave', onclick: async () => { await eliminarHabito(actual.id); avisar(`${actual.nombre} eliminado.`); ir('#hoy'); },
      }, 'Eliminar'),
      h('p', { class: 'nota' }, enPausa ? 'Está en pausa: no avisa ni se seca.' : 'En pausa no avisa ni se seca, y sus hojas se quedan en el árbol.'));
  }

  let enviado = false; // Un toque doble no debe crear el hábito dos veces.
  async function guardar(e) {
    e.preventDefault();
    if (enviado) return;
    const f = new FormData(formulario);
    const { errores, valores } = D.validarPlan({ ...Object.fromEntries(f), dias });
    for (const el of formulario.querySelectorAll('.error')) {
      const nombre = el.id.slice(2);
      el.textContent = errores[nombre] ?? '';
      document.getElementById(`c-${nombre}`)?.setAttribute('aria-invalid', String(nombre in errores));
    }
    const primero = Object.keys(errores)[0];
    if (primero) return (document.getElementById(`c-${primero}`) ?? botonesDias[0]).focus();
    enviado = true;
    const primerHabito = !datos.habitos.length;
    await guardarHabito(actual
      ? D.editarHabito(actual, valores, hoy)
      : D.crearHabito(valores, { id: crypto.randomUUID(), hoy, ranura: D.ranuraLibre(datos.habitos) })).catch((error) => { enviado = false; throw error; });
    if (primerHabito) cuidarDatos();
    avisar(actual ? 'Cambios guardados.' : `${valores.nombre} ya tiene su rama.`);
    ir(volver);
  }

  return {
    nodo: h('div', { class: 'pantalla texto' },
      h('header', { class: 'barra' }, h('a', { class: 'redondo volver', href: volver, 'aria-label': 'Volver' }, icono('atras')),
        h('h1', {}, actual ? actual.nombre : 'Nuevo hábito')),
      ideas && h('details', { class: 'plegado' }, h('summary', {}, 'Partir de una idea'), ideas),
      formulario),
  };
}
