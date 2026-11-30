import { describe, expect, test } from 'vitest';
import { esCalificacionValida } from '../src/lib/resenas.js';

describe('Validacion de resenas de jugadores', () => {
  test('UT-09: una resena de seis estrellas se rechaza', () => {
    expect(esCalificacionValida(6)).toBe(false);
  });

  test.each([1, 2, 3, 4, 5])('acepta una calificacion entera de %i estrellas', (nota) => {
    expect(esCalificacionValida(nota)).toBe(true);
  });

  test.each([0, -1, 3.5, NaN, Infinity])('rechaza la calificacion invalida %s', (nota) => {
    expect(esCalificacionValida(nota)).toBe(false);
  });
});
