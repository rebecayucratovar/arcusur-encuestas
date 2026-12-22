// Simulación Monte Carlo de la demanda de posgrado 2026–2030 (pestaña Escenarios, M16).
//
// El modelo determinista de escenarios.ts da un solo valor por año. Aquí se repite la
// proyección muchas veces (réplicas) haciendo aleatorias las cantidades inciertas:
//   1. Línea base: la proporción de interesados se remuestrea (bootstrap paramétrico):
//      interesados ~ Binomial(n, p̂). Refleja el error de muestreo de la encuesta.
//   2. Becas: cada titulado sin interés acepta la beca con probabilidad = % elegido:
//      nuevos ~ Binomial(sin interés, beca).
//   3. Interés en IA: el crecimiento elegido varía ±50 % (distribución triangular).
//   4. Crecimiento anual: cada año ~ Normal(4 %, 2 %), en lugar del 4 % fijo.
//   5. Preferencia por la FCyT: ~ Binomial(con preferencia, p̂) / con preferencia.
// De las réplicas se obtiene la media y los percentiles 5 y 95 (intervalo del 90 %),
// y la probabilidad de que las plazas FCyT no alcancen (cobertura < 90 %) en el último año.

import type { Survey } from '../types'
import type { Fila } from './demo'
import { SUPUESTOS, type Parametros } from './escenarios'

export const REPLICAS = [1000, 5000, 10000]
export const DESVIO_CRECIMIENTO = 0.02
export const VARIACION_IA = 0.5

/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da los mismos resultados. */
export function generador(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function binomial(n: number, p: number, azar: () => number): number {
  let k = 0
  for (let i = 0; i < n; i++) if (azar() < p) k++
  return k
}

/** Normal estándar por Box–Muller. */
export function normal(azar: () => number): number {
  const u = 1 - azar()
  const v = azar()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** Triangular entre a y b con moda c. */
export function triangular(a: number, c: number, b: number, azar: () => number): number {
  if (b === a) return a
  const u = azar()
  const f = (c - a) / (b - a)
  return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c))
}

/** Percentil q (0–1) con interpolación lineal; `ordenados` de menor a mayor. */
export function percentil(ordenados: number[], q: number): number {
  if (ordenados.length === 0) return 0
  const pos = (ordenados.length - 1) * q
  const i = Math.floor(pos)
  const resto = pos - i
  return ordenados[i] + (ordenados[Math.min(i + 1, ordenados.length - 1)] - ordenados[i]) * resto
}

export interface ResumenAnio { anio: number; media: number; p5: number; p95: number; desvio: number }

export interface ResultadoMonteCarlo {
  replicas: number
  semilla: number
  anios: ResumenAnio[]
  /** Probabilidad (0–1) de que la cobertura de plazas FCyT sea menor al 90 % en el último año. */
  probInsuficiente: number
  /** Cobertura FCyT del último año: media y percentiles (en %). */
  cobertura: { media: number; p5: number; p95: number } | null
  /** Valores del último año, para el histograma. */
  ultimoAnio: number[]
}

export function simularMonteCarlo(
  encuesta: Survey | null, filas: Fila[], p: Parametros, replicas = 1000, semilla = 2026,
): ResultadoMonteCarlo {
  const azar = generador(semilla)
  const opciones = encuesta?.sections.flatMap((s) => s.questions).find((q) => q.code === 'area_posgrado')?.options ?? []
  const valoresArea = new Set(opciones.map((o) => o.value))
  const n = filas.length
  const conArea = filas.filter((f) => f.interes_posgrado === 'si' && f.area_posgrado && valoresArea.has(String(f.area_posgrado)))
  const pInteres = n ? conArea.length / n : 0
  const proporcionIA = conArea.length ? conArea.filter((f) => f.area_posgrado === 'ia').length / conArea.length : 0
  const sinInteres = filas.filter((f) => f.formacion === 'no' && f.interes_posgrado === 'no').length
  const conPreferencia = filas.filter((f) => f.interes_posgrado === 'si' && f.organizacion_posgrado)
  const pFcyt = conPreferencia.length
    ? conPreferencia.filter((f) => f.organizacion_posgrado === 'posgrado_fcyt').length / conPreferencia.length
    : 0
  const plazas = SUPUESTOS.plazasReferencia * (1 + p.aumentoPlazas / 100)
  const { anios, incorporacion, crecimientoAnual } = SUPUESTOS

  const porAnio: number[][] = anios.map(() => [])
  const coberturas: number[] = []
  let insuficientes = 0

  for (let r = 0; r < replicas; r++) {
    const base = binomial(n, pInteres, azar)
    const nuevos = binomial(sinInteres, p.beca / 100, azar)
    const ia = p.crecimientoIA / 100
    const iaAzar = triangular(ia * (1 - VARIACION_IA), ia, ia * (1 + VARIACION_IA), azar)
    const escenario = (base + nuevos) * (1 + proporcionIA * iaAzar)

    let factor = 1
    let ultimo = 0
    anios.forEach((_, i) => {
      if (i > 0) factor *= 1 + crecimientoAnual + DESVIO_CRECIMIENTO * normal(azar)
      ultimo = (base + (escenario - base) * incorporacion[i]) * factor
      porAnio[i].push(ultimo)
    })

    const fcyt = conPreferencia.length ? binomial(conPreferencia.length, pFcyt, azar) / conPreferencia.length : 0
    const demandaFcyt = ultimo * fcyt
    if (demandaFcyt > 0) {
      const c = (plazas / demandaFcyt) * 100
      coberturas.push(c)
      if (c < 90) insuficientes++
    }
  }

  const resumen = porAnio.map((valores, i) => {
    const media = valores.reduce((a, v) => a + v, 0) / Math.max(1, valores.length)
    const varianza = valores.reduce((a, v) => a + (v - media) ** 2, 0) / Math.max(1, valores.length - 1)
    const ordenados = [...valores].sort((a, b) => a - b)
    return { anio: anios[i], media, p5: percentil(ordenados, 0.05), p95: percentil(ordenados, 0.95), desvio: Math.sqrt(varianza) }
  })
  const cobOrd = [...coberturas].sort((a, b) => a - b)

  return {
    replicas,
    semilla,
    anios: resumen,
    probInsuficiente: coberturas.length ? insuficientes / coberturas.length : 0,
    cobertura: cobOrd.length
      ? { media: cobOrd.reduce((a, v) => a + v, 0) / cobOrd.length, p5: percentil(cobOrd, 0.05), p95: percentil(cobOrd, 0.95) }
      : null,
    ultimoAnio: porAnio[porAnio.length - 1],
  }
}

/** Histograma de `valores` en `clases` intervalos iguales. */
export function histograma(valores: number[], clases = 12): { desde: number; hasta: number; frecuencia: number }[] {
  if (valores.length === 0) return []
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  const ancho = (max - min) / clases || 1
  const salida = Array.from({ length: clases }, (_, i) => ({ desde: min + i * ancho, hasta: min + (i + 1) * ancho, frecuencia: 0 }))
  for (const v of valores) salida[Math.min(clases - 1, Math.floor((v - min) / ancho))].frecuencia++
  return salida
}
