// Simulación Monte Carlo de Escenarios (M16).
import { describe, expect, it } from 'vitest'
import type { Survey } from '../types'
import type { Fila } from './demo'
import { simular } from './escenarios'
import { binomial, generador, histograma, normal, percentil, simularMonteCarlo } from './montecarlo'

const encuesta = {
  sections: [{ questions: [{ code: 'area_posgrado', options: [
    { value: 'ia', label: 'Inteligencia artificial' }, { value: 'redes', label: 'Redes' }] }] }],
} as unknown as Survey

// 100 titulados: 40 interesados (20 IA, 20 redes; 25 prefieren la FCyT), 30 sin interés ni posgrado.
const filas: Fila[] = Array.from({ length: 100 }, (_, i) => {
  if (i < 40) return { interes_posgrado: 'si', area_posgrado: i < 20 ? 'ia' : 'redes', organizacion_posgrado: i < 25 ? 'posgrado_fcyt' : 'otra', formacion: 'no' }
  if (i < 70) return { interes_posgrado: 'no', formacion: 'no' }
  return { interes_posgrado: 'no', formacion: 'si' }
})

describe('generadores aleatorios', () => {
  it('la misma semilla repite la secuencia', () => {
    const a = generador(7), b = generador(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it('binomial y normal tienen la media esperada', () => {
    const azar = generador(1)
    const muestras = Array.from({ length: 4000 }, () => binomial(50, 0.3, azar))
    expect(muestras.reduce((a, v) => a + v, 0) / muestras.length).toBeCloseTo(15, 0)
    const normales = Array.from({ length: 20000 }, () => normal(azar))
    expect(normales.reduce((a, v) => a + v, 0) / normales.length).toBeCloseTo(0, 1)
  })

  it('percentil interpola', () => {
    expect(percentil([1, 2, 3, 4, 5], 0.5)).toBe(3)
    expect(percentil([0, 10], 0.05)).toBeCloseTo(0.5)
  })
})

describe('simularMonteCarlo', () => {
  const p = { beca: 30, crecimientoIA: 40, aumentoPlazas: 20 }

  it('la media de las réplicas se acerca al modelo determinista', () => {
    const mc = simularMonteCarlo(encuesta, filas, p, 5000)
    const det = simular(encuesta, filas, p)
    mc.anios.forEach((a, i) => {
      expect(Math.abs(a.media - det.proyeccion[i].escenario) / det.proyeccion[i].escenario).toBeLessThan(0.03)
    })
  })

  it('el intervalo contiene la media y se ensancha con los años', () => {
    const { anios } = simularMonteCarlo(encuesta, filas, p, 2000)
    for (const a of anios) expect(a.p5).toBeLessThanOrEqual(a.media)
    for (const a of anios) expect(a.p95).toBeGreaterThanOrEqual(a.media)
    expect(anios[4].p95 - anios[4].p5).toBeGreaterThan(anios[0].p95 - anios[0].p5)
  })

  it('es reproducible con la misma semilla', () => {
    expect(simularMonteCarlo(encuesta, filas, p, 500, 11)).toEqual(simularMonteCarlo(encuesta, filas, p, 500, 11))
  })

  it('más plazas reduce la probabilidad de cobertura insuficiente', () => {
    const pocas = simularMonteCarlo(encuesta, filas, { ...p, aumentoPlazas: 0 }, 2000)
    const muchas = simularMonteCarlo(encuesta, filas, { ...p, aumentoPlazas: 150 }, 2000)
    expect(muchas.probInsuficiente).toBeLessThanOrEqual(pocas.probInsuficiente)
  })

  it('histograma reparte todas las réplicas', () => {
    const { ultimoAnio } = simularMonteCarlo(encuesta, filas, p, 1000)
    expect(histograma(ultimoAnio, 10).reduce((a, c) => a + c.frecuencia, 0)).toBe(1000)
  })
})
