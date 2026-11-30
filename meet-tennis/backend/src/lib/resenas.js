// La ruta convierte la entrada a Number antes de aplicar esta regla.
export function esCalificacionValida(nota) {
  return Number.isInteger(nota) && nota >= 1 && nota <= 5;
}
