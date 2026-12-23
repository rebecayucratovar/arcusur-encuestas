import type { Admin } from '../lib/sesion'
import type { FilaRespuesta } from '../lib/respuestas'
import type { Answers, Errors, Survey } from '../types'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

/** Error 422 del backend: un mensaje por código de pregunta. */
export class ErrorValidacion extends Error {
  errores: Errors

  constructor(errores: Errors) {
    super('Hay respuestas por corregir.')
    this.errores = errores
  }
}

export async function obtenerEncuesta(slug: string): Promise<Survey> {
  const r = await fetch(`${API_URL}/encuestas/${slug}`)
  if (!r.ok) throw new Error(`No se pudo cargar la encuesta (${r.status}).`)
  return r.json()
}

export interface ExtrasEnvio {
  /** Campo trampa invisible; una persona lo deja vacío. */
  sitio_web?: string
  /** Token de Cloudflare Turnstile, si el CAPTCHA está activo. */
  captcha?: string | null
}

export async function enviarRespuestas(slug: string, answers: Answers, consent: boolean, extras: ExtrasEnvio = {}): Promise<string> {
  const r = await fetch(`${API_URL}/encuestas/${slug}/respuestas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers, consent, sitio_web: extras.sitio_web ?? '', captcha: extras.captcha ?? null }),
  })
  if (r.status === 422) {
    const { detail } = await r.json()
    if (detail?.errores?.consentimiento) throw new Error(detail.errores.consentimiento)
    if (detail?.errores?.captcha) throw new Error(detail.errores.captcha)
    if (detail?.errores && Object.keys(detail.errores).length === 0) throw new Error(detail?.mensaje ?? 'No se pudo registrar el envío.')
    throw new ErrorValidacion(detail?.errores ?? {})
  }
  if (r.status === 429) {
    const { detail } = await r.json().catch(() => ({ detail: null }))
    throw new Error(detail?.mensaje ?? 'Se recibieron demasiados envíos desde esta conexión. Intente más tarde.')
  }
  if (!r.ok) throw new Error(`No se pudo enviar la encuesta (${r.status}).`)
  return (await r.json()).submission_id
}

/** fetch a una ruta protegida del backend (para el importador y el panel). */
export async function fetchAdmin(token: string, ruta: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return fetch(`${API_URL}${ruta}`, { ...init, headers })
}

/** Verifica que el token pertenezca a un miembro activo del Comité. */
export async function obtenerAdmin(token: string): Promise<Admin> {
  const r = await fetchAdmin(token, '/auth/yo')
  if (!r.ok) {
    const { detail } = await r.json().catch(() => ({ detail: null }))
    throw new Error(detail ?? `No se pudo verificar la sesión (${r.status}).`)
  }
  return r.json()
}

/** Respuestas analíticas reales; el backend excluye los datos de contacto. */
export async function obtenerRespuestas(token: string, slug: string): Promise<FilaRespuesta[]> {
  const r = await fetchAdmin(token, `/admin/respuestas/${encodeURIComponent(slug)}`)
  if (!r.ok) {
    const { detail } = await r.json().catch(() => ({ detail: null }))
    throw new Error(typeof detail === 'string' ? detail : `No se pudieron cargar las respuestas (${r.status}).`)
  }
  return r.json()
}


/** Catálogo protegido para el panel y la vista previa; nunca publica la versión. */
export async function obtenerCatalogoAdmin(token: string, slug: string): Promise<Survey> {
  const r = await fetchAdmin(token, `/admin/encuestas/${encodeURIComponent(slug)}/vista-previa`)
  if (!r.ok) {
    const { detail } = await r.json().catch(() => ({ detail: null }))
    throw new Error(typeof detail === 'string' ? detail : `No se pudo cargar la vista previa (${r.status}).`)
  }
  return r.json()
}
