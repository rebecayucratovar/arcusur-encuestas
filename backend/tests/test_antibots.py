"""Unicidad de correo, campo trampa y CAPTCHA opcional del formulario público (M13)."""

from fastapi.testclient import TestClient

from app import antibots, respuestas
from app.main import app
from tests.conftest import respuesta_valida
from tests.test_guardar_respuestas import base  # noqa: F401  (fixture)


def _post(datos, **extra):
    return TestClient(app).post("/encuestas/empleadores/respuestas", json={"answers": datos, "consent": True, **extra})


def test_correo_repetido_se_rechaza_en_su_pregunta(base, monkeypatch, empleadores):  # noqa: F811
    monkeypatch.setattr(respuestas, "cargar_encuesta", lambda slug: empleadores)
    vistos = []
    monkeypatch.setattr(antibots, "correo_repetido", lambda sid, c: (c.lower() in vistos) or vistos.append(c.lower()))
    datos = respuesta_valida(empleadores)
    assert _post(datos).status_code == 201
    r = _post(datos | {"correo": datos["correo"].upper()})
    assert r.status_code == 422
    assert r.json()["detail"]["errores"] == {"correo": antibots.CORREO_REPETIDO}
    assert len(base.tablas["tss_submissions"]) == 1


def test_importacion_no_controla_correos(base, monkeypatch, empleadores):  # noqa: F811
    monkeypatch.setattr(antibots, "correo_repetido", lambda sid, c: True)
    respuestas.guardar_respuesta("empleadores", respuesta_valida(empleadores), encuesta=empleadores, importado=True)
    assert len(base.tablas["tss_submissions"]) == 1


def test_campo_trampa_lleno_se_rechaza(base, monkeypatch, empleadores):  # noqa: F811
    monkeypatch.setattr(respuestas, "cargar_encuesta", lambda slug: empleadores)
    r = _post(respuesta_valida(empleadores), sitio_web="http://spam.example")
    assert r.status_code == 422
    assert not base.tablas.get("tss_submissions")


def test_captcha_solo_se_exige_con_clave(base, monkeypatch, empleadores):  # noqa: F811
    monkeypatch.setattr(respuestas, "cargar_encuesta", lambda slug: empleadores)
    datos = respuesta_valida(empleadores)
    monkeypatch.setenv("TURNSTILE_SECRET", "clave-de-prueba")
    r = _post(datos)
    assert r.status_code == 422 and "captcha" in r.json()["detail"]["errores"]
    monkeypatch.setattr(antibots, "verificar_captcha", lambda token, ip=None: token == "ok")
    assert _post(datos, captcha="ok").status_code == 201


def test_escapar_comodines_del_like():
    assert antibots._escapar_like("a_b%c") == "a\\_b\\%c"
