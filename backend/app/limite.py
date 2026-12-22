"""Límite de envíos por conexión para el formulario público (M13).

Cuenta en memoria cuántos envíos llegaron de cada IP en la última ventana de tiempo.
No guarda la IP en la base de datos: los registros se olvidan solos al pasar la ventana
(y al reiniciar el servidor). Basta para frenar envíos automáticos o repetidos; no
reemplaza un CAPTCHA.

Configurable con la variable LIMITE_ENVIOS="cantidad/segundos" (por defecto 5/600:
cinco envíos cada diez minutos por conexión). LIMITE_ENVIOS=0 lo desactiva.
"""

import os
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request


def _leer_config(texto):
    if texto.strip() in ("", "0"):
        return 0, 1
    cantidad, segundos = texto.split("/")
    return int(cantidad), int(segundos)


class LimiteEnvios:
    def __init__(self, cantidad, segundos, reloj=time.monotonic):
        self.cantidad, self.segundos, self.reloj = cantidad, segundos, reloj
        self._envios = defaultdict(deque)
        self._candado = threading.Lock()

    def registrar(self, clave):
        """Anota un envío de `clave`. Devuelve 0 si se permite, o los segundos a esperar."""
        if self.cantidad <= 0:
            return 0
        ahora = self.reloj()
        with self._candado:
            envios = self._envios[clave]
            while envios and ahora - envios[0] >= self.segundos:
                envios.popleft()
            if len(envios) >= self.cantidad:
                return int(self.segundos - (ahora - envios[0])) + 1
            envios.append(ahora)
            # Limpieza ocasional de conexiones que ya no envían.
            if len(self._envios) > 10_000:
                for k in [k for k, v in self._envios.items() if not v or ahora - v[-1] >= self.segundos]:
                    del self._envios[k]
            return 0

    def reiniciar(self):
        with self._candado:
            self._envios.clear()


limite_envios = LimiteEnvios(*_leer_config(os.getenv("LIMITE_ENVIOS", "5/600")))


def ip_cliente(request: Request):
    """IP de quien envía. En Render la API está detrás de un proxy que agrega la IP real
    al final de X-Forwarded-For; se toma la última para que no se pueda falsificar
    escribiendo el encabezado a mano."""
    reenviada = request.headers.get("x-forwarded-for")
    if reenviada:
        return reenviada.split(",")[-1].strip()
    return request.client.host if request.client else "desconocida"


def controlar_envio(request: Request):
    """Dependencia de FastAPI: responde 429 si la conexión superó el límite."""
    espera = limite_envios.registrar(ip_cliente(request))
    if espera:
        minutos = max(1, round(espera / 60))
        raise HTTPException(
            429,
            {"mensaje": f"Se recibieron demasiados envíos desde esta conexión. "
                        f"Intente de nuevo en {minutos} minuto{'s' if minutos > 1 else ''}."},
            headers={"Retry-After": str(espera)},
        )
