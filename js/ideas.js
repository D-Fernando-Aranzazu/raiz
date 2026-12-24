// Puntos de partida para no enfrentar un formulario vacío. Todo se puede cambiar.
// Las señales son momentos, no horas: sirven igual en cualquier turno.
export const IDEAS = {
  leer: {
    nombre: 'Leer', si: 'termino de almorzar', entonces: 'leo 2 páginas',
    minima: '2 páginas', completa: '10 páginas', dias: null, umbral: 2,
  },
  entrenar: {
    nombre: 'Entrenar', si: 'llego a casa y suelto el bolso', entonces: 'hago 1 flexión',
    minima: '1 flexión', completa: '30 minutos de rutina', dias: null, umbral: 2,
  },
  estudiar: {
    nombre: 'Estudiar', si: 'me sirvo el café', entonces: 'abro mis apuntes y leo un párrafo',
    minima: 'un párrafo', completa: '25 minutos sin celular', dias: null, umbral: 2,
  },
  ingles: {
    nombre: 'Practicar inglés', si: 'me pongo los audífonos', entonces: 'escucho 5 minutos en inglés',
    minima: '5 minutos', completa: '20 minutos', dias: null, umbral: 2,
  },
  tio: {
    nombre: 'Ser buen tío', si: 'veo algo que les gustaría a mis sobrinos', entonces: 'les mando un audio',
    minima: 'un mensaje', completa: 'un rato juntos o una llamada', dias: null, umbral: 7,
  },
  youtube: {
    nombre: 'Menos YouTube', si: 'abro YouTube sin buscar algo puntual', entonces: 'lo cierro y me paro un momento',
    minima: 'cerrarlo una vez, o no abrirlo', completa: 'todo el día sin YouTube suelto', dias: null, umbral: 7,
  },
};
