"""HU-11: consultar eventos y cobros con filtros, orden y paginación."""
from datetime import date, datetime
from pathlib import Path
from secrets import token_hex
from zoneinfo import ZoneInfo

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.api import carril
from app.application.consultar import Filtro, FiltroInvalido, Pagina
from app.domain.usuario import Rol, Usuario
from app.infrastructure import db, eventos
from app.infrastructure.seguridad import emitir_token
from app.main import app

BOGOTA = ZoneInfo("America/Bogota")


def test_fecha_inicial_mayor_que_la_final():
    with pytest.raises(FiltroInvalido, match="fecha inicial"):
        Filtro(desde=date(2026, 11, 28), hasta=date(2026, 11, 27)).validar()


def test_paginas_se_calculan_por_tamano():
    assert Pagina([], 45, 1, 20).paginas == 3
    assert Pagina([], 0, 1, 20).paginas == 1


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    motor = create_engine(f"sqlite:///{tmp_path / 'consultas.db'}")
    monkeypatch.setattr(db, "motor_db", lambda: motor)
    monkeypatch.setattr(eventos, "motor_db", lambda: motor)
    monkeypatch.setenv("JWT_SECRET", token_hex(32))
    monkeypatch.setenv("UMBRAL_CONFIANZA", "0.80")
    monkeypatch.setenv("LECTOR_PLACAS", "simulador")
    try:
        command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
        with TestClient(app) as cliente:
            operador = como(Rol.OPERADOR)

            def mover(ruta, placa, dia, hora):
                monkeypatch.setattr(carril, "ahora_bogota", lambda: datetime(2026, 11, dia, hora, tzinfo=BOGOTA))
                cuerpo = {"placa": placa, "sede_id": 1}
                if ruta == "entrada":
                    cuerpo["confianza"] = 0.95
                r = cliente.post(f"/api/v1/carril/{ruta}", json=cuerpo, headers=operador)
                assert r.status_code == 201, r.text

            mover("entrada", "ABC123", 26, 10)
            mover("salida", "ABC123", 26, 18)
            mover("entrada", "DEF456", 27, 9)
            mover("entrada", "ABC123", 27, 11)
            mover("salida", "DEF456", 27, 12)
            yield cliente
    finally:
        motor.dispose()


def como(rol: Rol) -> dict[str, str]:
    return {"Authorization": f"Bearer {emitir_token(Usuario(rol.value.lower(), '', rol))}"}


def eventos_de(cliente, **filtros):
    r = cliente.get("/api/v1/consultas/eventos", params=filtros, headers=como(Rol.ADMIN))
    assert r.status_code == 200, r.text
    return r.json()


def test_filtra_por_placa_y_ordena_del_mas_reciente(cliente):
    datos = eventos_de(cliente, placa="abc-123")
    assert datos["total"] == 3
    assert [(e["tipo"], e["fecha_hora"][:13]) for e in datos["items"]] == [
        ("ENTRADA", "2026-11-27T11"), ("SALIDA", "2026-11-26T18"), ("ENTRADA", "2026-11-26T10"),
    ]


def test_filtra_por_rango_de_fechas_y_estado(cliente):
    datos = eventos_de(cliente, desde="2026-11-27", hasta="2026-11-27", estado="cerrada")
    assert [(e["placa"], e["motivo"]) for e in datos["items"]] == [
        ("DEF456", "Pago pendiente: $3.850"),
        ("ABC123", "Alerta anti-passback: el vehículo ya está registrado adentro"),
    ]


def test_pagina_los_resultados(cliente):
    primera = eventos_de(cliente, tamano=2)
    segunda = eventos_de(cliente, tamano=2, pagina=2)
    assert (primera["total"], primera["paginas"]) == (5, 3)
    assert {e["id"] for e in primera["items"]}.isdisjoint({e["id"] for e in segunda["items"]})


def test_sin_resultados_devuelve_lista_vacia(cliente):
    datos = eventos_de(cliente, placa="ZZZ999")
    assert (datos["items"], datos["total"], datos["paginas"]) == ([], 0, 1)


def test_consulta_cobros_por_estado(cliente):
    r = cliente.get("/api/v1/consultas/cobros", params={"estado": "PENDIENTE"}, headers=como(Rol.ADMIN))
    assert r.status_code == 200
    cobros = r.json()["items"]
    assert [(c["placa"], c["dia_operativo"], c["valor"]) for c in cobros] == [
        ("DEF456", "2026-11-27", 3850), ("ABC123", "2026-11-26", 3850),
    ]
    assert all(c["estado"] == "PENDIENTE" for c in cobros)


def test_rango_de_fechas_invertido_da_422(cliente):
    r = cliente.get("/api/v1/consultas/eventos", params={"desde": "2026-11-28", "hasta": "2026-11-27"},
                    headers=como(Rol.ADMIN))
    assert r.status_code == 422
    assert "fecha inicial" in r.json()["detail"]


def test_el_operador_no_puede_consultar(cliente):
    r = cliente.get("/api/v1/consultas/eventos", headers=como(Rol.OPERADOR))
    assert r.status_code == 403
