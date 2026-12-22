"""Límite de envíos por IP del formulario público (M13)."""

from fastapi.testclient import TestClient

from app import respuestas
from app.limite import LimiteEnvios, _leer_config, limite_envios
from app.main import app
from tests.conftest import respuesta_valida
from tests.test_guardar_respuestas import base  # noqa: F401  (fixture)


class Reloj:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def test_permite_hasta_el_limite_y_luego_pide_esperar():
    reloj = Reloj()
    limite = LimiteEnvios(3, 600, reloj)
    assert [limite.registrar("1.1.1.1") for _ in range(3)] == [0, 0, 0]
    assert limite.registrar("1.1.1.1") == 601
    reloj.t = 300
    assert limite.registrar("1.1.1.1") == 301


def test_cada_ip_tiene_su_cuenta():
    limite = LimiteEnvios(1, 600, Reloj())
    assert limite.registrar("1.1.1.1") == 0
    assert limite.registrar("2.2.2.2") == 0
    assert limite.registrar("1.1.1.1") > 0


def test_la_ventana_se_libera_con_el_tiempo():
    reloj = Reloj()
    limite = LimiteEnvios(2, 600, reloj)
    limite.registrar("ip"), limite.registrar("ip")
    reloj.t = 600
    assert limite.registrar("ip") == 0


def test_configuracion():
    assert _leer_config("5/600") == (5, 600)
    assert _leer_config("0")[0] == 0
    assert LimiteEnvios(0, 1).registrar("ip") == 0  # desactivado


def test_post_devuelve_429_al_superar_el_limite(base, monkeypatch, titulados):  # noqa: F811
    monkeypatch.setattr(respuestas, "cargar_encuesta", lambda slug: titulados)
    monkeypatch.setattr(limite_envios, "cantidad", 2)
    cliente = TestClient(app)
    datos = {"answers": respuesta_valida(titulados), "consent": True}
    cabecera = {"X-Forwarded-For": "200.87.1.10"}

    assert cliente.post("/encuestas/titulados/respuestas", json=datos, headers=cabecera).status_code == 201
    assert cliente.post("/encuestas/titulados/respuestas", json=datos, headers=cabecera).status_code == 201
    r = cliente.post("/encuestas/titulados/respuestas", json=datos, headers=cabecera)
    assert r.status_code == 429
    assert "demasiados envíos" in r.json()["detail"]["mensaje"]
    assert int(r.headers["Retry-After"]) > 0
    assert len(base.tablas["tss_submissions"]) == 2

    # Otra conexión sigue pudiendo enviar.
    otra = {"X-Forwarded-For": "200.87.1.11"}
    assert cliente.post("/encuestas/titulados/respuestas", json=datos, headers=otra).status_code == 201


def test_no_se_puede_esquivar_falsificando_el_encabezado(base, monkeypatch, titulados):  # noqa: F811
    monkeypatch.setattr(respuestas, "cargar_encuesta", lambda slug: titulados)
    monkeypatch.setattr(limite_envios, "cantidad", 1)
    cliente = TestClient(app)
    datos = {"answers": respuesta_valida(titulados), "consent": True}
    # El atacante inventa la primera IP; el proxy agrega la real al final.
    assert cliente.post("/encuestas/titulados/respuestas", json=datos,
                        headers={"X-Forwarded-For": "9.9.9.1, 200.87.1.10"}).status_code == 201
    assert cliente.post("/encuestas/titulados/respuestas", json=datos,
                        headers={"X-Forwarded-For": "9.9.9.2, 200.87.1.10"}).status_code == 429
