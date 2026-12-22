import type { Answers, AnswerValue, Errors, Question, Survey } from '../types'
import { evaluar } from './condiciones'

// Reglas equivalentes a backend/app/validacion.py. El backend vuelve a validar
// al guardar; esto solo evita que el usuario avance con errores evidentes.

const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const RE_TELEFONO = /^\+?[\d\s-]{6,20}$/
const RE_URL = /^https?:\/\/\S+\.\S+$/i
const RE_NUMERO = /^\d+(?:[.,]\d+)?$/

export const OBLIGATORIA = 'Esta pregunta es obligatoria.'

// Largo máximo de los textos libres (los mismos valores que el backend).
export const MAX_TEXTO_LARGO = 2000 // long_text
export const MAX_TEXTO_CORTO = 300 // short_text y email

export function vacio(valor: AnswerValue | undefined): boolean {
  if (valor === undefined) return true
  return Array.isArray(valor) ? valor.length === 0 : valor.trim() === ''
}

/** Respuestas solo de las preguntas visibles, evaluadas en orden (como el backend). */
export function respuestasVisibles(encuesta: Survey, respuestas: Answers): Answers {
  const visibles: Answers = {}
  for (const s of encuesta.sections) {
    for (const q of s.questions) {
      if (!evaluar(q.display_condition, visibles)) continue
      const valor = respuestas[q.code]
      if (!vacio(valor)) visibles[q.code] = valor
    }
  }
  return visibles
}

export function esVisible(q: Question, visibles: Answers): boolean {
  return evaluar(q.display_condition, visibles)
}

function validarValor(q: Question, valor: AnswerValue, visibles: Answers, importado = false): string | null {
  const cfg = q.configuration
  if (q.question_type === 'multiple_choice') {
    if (importado) return null // versiones anteriores del formulario pedían otra cantidad
    const n = Array.isArray(valor) ? valor.length : 1
    const { min_selected: mn, max_selected: mx } = cfg
    if (mn !== undefined && mn === mx && n !== mn) return `Seleccione exactamente ${mn} opciones.`
    if (mn !== undefined && n < mn) return `Seleccione al menos ${mn} opciones.`
    if (mx !== undefined && n > mx) return `Seleccione como máximo ${mx} opciones.`
    return null
  }
  if (Array.isArray(valor)) return null
  const texto = valor.trim()

  const maximo = q.question_type === 'long_text' ? MAX_TEXTO_LARGO : MAX_TEXTO_CORTO
  if (!importado && texto.length > maximo) {
    return `El texto no puede superar los ${maximo} caracteres (tiene ${texto.length}).`
  }

  if (q.question_type === 'email') return RE_EMAIL.test(texto) ? null : 'Correo electrónico no válido.'
  if (cfg.input === 'decimal') {
    // En el formulario la regla es «solo un número, sin espacios»; los archivos importados se recortan.
    const sinRecortar = importado ? texto : valor
    if (!RE_NUMERO.test(sinRecortar)) return 'Introduzca solo un número, sin espacios (puede usar decimales).'
    const n = Number(texto.replace(',', '.'))
    if (cfg.min !== undefined && n < cfg.min) return `El valor mínimo es ${cfg.min}.`
    if (cfg.max !== undefined && n > cfg.max) return `El valor máximo es ${cfg.max}.`
    const tope = cfg.max_question ? visibles[cfg.max_question] : undefined
    if (typeof tope === 'string' && RE_NUMERO.test(tope.trim()) && n > Number(tope.trim().replace(',', '.'))) {
      return `No puede ser mayor que ${tope.trim()}.`
    }
  }
  if (cfg.input === 'phone' && !RE_TELEFONO.test(texto)) return 'Número de teléfono no válido.'
  if (cfg.input === 'url' && !RE_URL.test(texto)) {
    return 'Enlace no válido (debe empezar con http:// o https://).'
  }
  return null
}

/**
 * Errores de las preguntas visibles de una sección (o de toda la encuesta si no se indica).
 * `importado`: filas de CSV; no exige obligatorias ni cantidad de opciones (igual que el backend).
 */
export function validar(encuesta: Survey, respuestas: Answers, seccionId?: string, importado = false): Errors {
  const visibles = respuestasVisibles(encuesta, respuestas)
  const errores: Errors = {}
  for (const s of encuesta.sections) {
    if (seccionId && s.id !== seccionId) continue
    for (const q of s.questions) {
      if (!esVisible(q, visibles)) continue
      const valor = respuestas[q.code]
      if (vacio(valor)) {
        if (importado) continue
        const grupo = q.configuration.require_one_of
        if (grupo && !grupo.some((c) => !vacio(visibles[c]))) {
          errores[q.code] = "Seleccione una opción o complete el campo 'Otro'."
        } else if (q.required) {
          errores[q.code] = OBLIGATORIA
        }
        continue
      }
      const error = validarValor(q, valor, visibles, importado)
      if (error) errores[q.code] = error
    }
  }
  return errores
}
