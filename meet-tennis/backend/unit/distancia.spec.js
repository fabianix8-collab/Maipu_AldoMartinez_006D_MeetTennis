import { describe, expect, test } from 'vitest';
import { distanciaKm } from '../src/lib/utils.js';

describe('Distancia geodesica en kilometros', () => {
  test('UT-08: un grado de longitud en el ecuador equivale aproximadamente a 111,195 km', () => {
    expect(distanciaKm(0, 0, 0, 1)).toBeCloseTo(111.195, 3);
  });

  test('dos coordenadas identicas tienen distancia cero', () => {
    expect(distanciaKm(-33.4378, -70.6505, -33.4378, -70.6505)).toBe(0);
  });

  test('la distancia no depende del sentido del recorrido', () => {
    expect(distanciaKm(-33.4378, -70.6505, -33.5106, -70.7572)).toBeCloseTo(
      distanciaKm(-33.5106, -70.7572, -33.4378, -70.6505), 10,
    );
  });
});
