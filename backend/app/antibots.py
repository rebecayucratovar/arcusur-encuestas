"""Controles contra envíos automáticos o repetidos en el formulario público (plan de mejoras M13).

- Unicidad: no se acepta un segundo envío con el mismo correo en la misma encuesta.
- Trampa (honeypot): un campo oculto que una persona nunca llena; los robots sí.
- CAPTCHA: Cloudflare Turnstile, solo si TURNSTILE_SECRET está configurado en el
  servidor (y VITE_TURNSTILE_SITEKEY en el frontend). Sin esas claves no se exige,
  para que el sistema funcione igual en desarrollo.
"""

import json
import os
import urllib.parse
import urllib.request

from app.db import supabase

TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
CORREO_REPETIDO = "Ya se registró una respuesta con este correo en esta encuesta."
CAPTCHA_FALLIDO = "No se pudo verificar que el envío lo hace una persona. Vuelva a intentarlo."


def _escapar_like(texto):
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def correo_repetido(survey_id, correo):
    """True si ya hay un envío de esta encuesta con ese correo (sin distinguir mayúsculas)."""
    filas = (supabase.table("tss_submission_contacts")
             .select("submission_id, tss_submissions!inner(survey_id)")
             .ilike("email", _escapar_like(correo.strip()))
             .eq("tss_submissions.survey_id", survey_id)
             .limit(1).execute().data)
    return bool(filas)


def captcha_activo():
    return bool(os.getenv("TURNSTILE_SECRET"))


def verificar_captcha(token, ip=None):
    """Valida el token de Turnstile con Cloudflare. Sin clave configurada, no exige nada."""
    secreto = os.getenv("TURNSTILE_SECRET")
    if not secreto:
        return True
    if not token:
        return False
    datos = {"secret": secreto, "response": token}
    if ip:
        datos["remoteip"] = ip
    try:
        solicitud = urllib.request.Request(TURNSTILE_URL, data=urllib.parse.urlencode(datos).encode())
        with urllib.request.urlopen(solicitud, timeout=10) as r:
            return bool(json.load(r).get("success"))
    except Exception:
        return False
