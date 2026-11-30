import { describe, expect, test } from 'vitest';
import { partidoDesde, resumenJugador } from '../src/lib/ranking.js';

const jugador = 'jugador-prueba';
const rival = 'rival-prueba';
const categoria = '4ta Categoría';
const partido = (gano, categoriaRival = categoria) => ({
  jugador1_id: jugador,
  jugador2_id: rival,
  ganador_id: gano ? jugador : rival,
  categoria_j1: categoria,
  categoria_j2: categoriaRival,
  estado: 'confirmado',
});
const historial = (ganados, perdidos) => [
  ...Array.from({ length: ganados }, () => partido(true)),
  ...Array.from({ length: perdidos }, () => partido(false)),
];

describe('Puntos por partido', () => {
  test.each([
    ['3ra Categoría', 40],
    ['4ta Categoría', 25],
    ['5ta Categoría', 10],
  ])('UT-01: victoria ante %s suma %i puntos', (nivel, puntos) => {
    expect(partidoDesde(partido(true, nivel), jugador).puntos).toBe(puntos);
  });

  test.each([
    ['3ra Categoría', -5],
    ['4ta Categoría', -15],
    ['5ta Categoría', -25],
  ])('UT-02: derrota ante %s resta %i puntos', (nivel, puntos) => {
    expect(partidoDesde(partido(false, nivel), jugador).puntos).toBe(puntos);
  });

  test('el acumulado de puntos no baja de cero', () => {
    expect(resumenJugador(jugador, categoria, historial(0, 3)).puntos).toBe(0);
  });
});

describe('Ascenso con partidos confirmados de categoria igual o superior', () => {
  test('UT-03: nueve victorias de diez partidos habilitan el ascenso', () => {
    const resumen = resumenJugador(jugador, categoria, historial(9, 1));
    expect(resumen.partidosValidos).toBe(10);
    expect(resumen.efectividadAscenso).toBe(90);
    expect(resumen.puedeAscender).toBe(true);
    expect(resumen.proximaCategoria).toBe('3ra Categoría');
  });

  test('UT-04: ocho victorias de diez partidos no habilitan el ascenso', () => {
    const resumen = resumenJugador(jugador, categoria, historial(8, 2));
    expect(resumen.efectividadAscenso).toBe(80);
    expect(resumen.puedeAscender).toBe(false);
  });

  test('UT-05: nueve partidos jugados no alcanzan aunque se ganen todos', () => {
    const resumen = resumenJugador(jugador, categoria, historial(9, 0));
    expect(resumen.partidosValidos).toBe(9);
    expect(resumen.efectividadAscenso).toBe(100);
    expect(resumen.puedeAscender).toBe(false);
  });

  test('el umbral exacto de 85 por ciento permite el ascenso', () => {
    expect(resumenJugador(jugador, categoria, historial(17, 3)).puedeAscender).toBe(true);
  });

  test('las victorias contra categoria inferior no completan el minimo', () => {
    const partidos = [...historial(9, 0), partido(true, '5ta Categoría')];
    const resumen = resumenJugador(jugador, categoria, partidos);
    expect(resumen.partidosValidos).toBe(9);
    expect(resumen.puedeAscender).toBe(false);
  });
});
