// Codificación de respuestas abiertas de tecnologías (M08).
import { describe, expect, it } from 'vitest'
import { contarMenciones } from './brechas'

const menciones = (textos: string[]) => Object.fromEntries(contarMenciones(textos).map((t) => [t.termino, t.menciones]))

describe('contarMenciones', () => {
  it('reúne variantes en español e inglés', () => {
    const m = menciones(['Inteligencia Artificial', 'AI y cloud computing', 'IA', 'Artificial intelligence, cybersecurity'])
    expect(m['Inteligencia artificial']).toBe(4)
    expect(m['Computación en la nube']).toBe(1)
    expect(m['Ciberseguridad']).toBe(1)
  })

  it('no distingue tildes ni mayúsculas y cuenta una vez por respuesta', () => {
    const m = menciones(['Análisis de datos y ANALISIS DE DATOS', 'data analytics'])
    expect(m['Análisis de datos']).toBe(2)
  })

  it('ordena de mayor a menor y omite términos sin menciones', () => {
    const r = contarMenciones(['python', 'python y docker'])
    expect(r.map((t) => t.termino)).toEqual(['Python', 'Docker'])
  })
})
