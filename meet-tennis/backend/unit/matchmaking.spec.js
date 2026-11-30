import { describe, expect, test } from 'vitest';
import { calcularCoincidencias, intervaloCompatible, seCruzan } from '../src/lib/matchmaking.js';

const bloque = (id, dias, desde, hasta) => ({ id, dias, desde, hasta });

describe('Coincidencias de disponibilidad', () => {
  test('UT-06: devuelve los dias y el intervalo comun, no el bloque completo del rival', () => {
    const a = bloque(1, [1, 3], '18:00', '20:00');
    const b = bloque(2, [1, 5], '19:00', '21:00');
    expect(intervaloCompatible(a, b)).toEqual({ dias: [1], desde: '19:00', hasta: '20:00' });
    expect(seCruzan(a, b)).toBe(true);
  });

  test('UT-07: horarios incompatibles no generan coincidencias', () => {
    const a = bloque(1, [1], '18:00', '19:00');
    const b = bloque(2, [1], '20:00', '21:00');
    expect(intervaloCompatible(a, b)).toBeNull();
    expect(calcularCoincidencias([a], [b])).toEqual([]);
  });

  test('los bloques que solo se tocan en el extremo no coinciden', () => {
    expect(intervaloCompatible(
      bloque(1, [1], '18:00', '19:00'), bloque(2, [1], '19:00', '20:00'),
    )).toBeNull();
  });

  test('el mismo horario en dias diferentes no coincide', () => {
    expect(intervaloCompatible(
      bloque(1, [1], '18:00', '20:00'), bloque(2, [2], '18:00', '20:00'),
    )).toBeNull();
  });

  test('un bloque rival no se duplica cuando cruza con varios propios', () => {
    const a = bloque(1, [1], '18:00', '20:00');
    const b = bloque(2, [1], '19:00', '21:00');
    const rival = bloque(3, [1], '19:30', '20:30');
    const coincidencias = calcularCoincidencias([a, b], [rival]);
    expect(coincidencias).toHaveLength(1);
    expect(coincidencias[0].rivalSlot.id).toBe(3);
  });
});
