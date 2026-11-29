"""Vehículos dentro del parqueadero y últimos movimientos del carril."""
from datetime import datetime
from pathlib import Path
from secrets import token_hex
from zoneinfo import ZoneInfo

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.api import carril
from app.domain.usuario import Rol, Usuario
from app.infrastructure import db, eventos
from app.infrastructure.seguridad import emitir_token
from app.main import app

BOGOTA = ZoneInfo("America/Bogota")
HORA = {"actual": datetime(2026, 11, 29, 9, tzinfo=BOGOTA)}


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    motor = create_engine(f"sqlite:///{tmp_path / 'adentro.db'}")
    monkeypatch.setattr(db, "motor_db", lambda: motor)
    monkeypatch.setattr(eventos, "motor_db", lambda: motor)
    command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
    monkeypatch.setenv("JWT_SECRET", token_hex(32))
    monkeypatch.setenv("UMBRAL_CONFIANZA", "0.80")
    monkeypatch.setenv("LECTOR_PLACAS", "simulador")
    monkeypatch.delenv("ANTI_PASSBACK", raising=False)
    HORA["actual"] = datetime(2026, 11, 29, 9, tzinfo=BOGOTA)
    monkeypatch.setattr(carril, "ahora_bogota", lambda: HORA["actual"])
    token = emitir_token(Usuario("operador", "", Rol.OPERADOR))
    with TestClient(app, headers={"Authorization": f"Bearer {token}"}) as cliente:
        yield cliente
    motor.dispose()


def a_las(hora, minuto=0):
    HORA["actual"] = datetime(2026, 11, 29, hora, minuto, tzinfo=BOGOTA)


def entrar(cliente, placa, confianza=0.95):
    r = cliente.post("/api/v1/carril/entrada", json={"placa": placa, "confianza": confianza, "sede_id": 1})
    assert r.status_code == 201, r.text
    return r.json()


def adentro(cliente):
    r = cliente.get("/api/v1/carril/adentro", params={"sede_id": 1})
    assert r.status_code == 200, r.text
    return r.json()


def test_lista_carros_y_motos_que_estan_adentro_con_su_cobro(cliente):
    entrar(cliente, "ABC123")
    a_las(9, 30)
    entrar(cliente, "XYZ12A")
    lista = adentro(cliente)
    assert [(v["placa"], v["tipo_vehiculo"]) for v in lista] == [("XYZ12A", "MOTO"), ("ABC123", "CARRO")]
    carro = lista[1]
    assert (carro["cobro_valor"], carro["cobro_estado"]) == (3850, "PENDIENTE")
    assert carro["entrada"].startswith("2026-11-29T09:00")


def test_el_que_sale_ya_no_aparece(cliente):
    cobro = entrar(cliente, "ABC123")["cobro"]
    entrar(cliente, "DEF456")
    cliente.post(f"/api/v1/cobros/{cobro['id']}/pagos", headers={"Idempotency-Key": "adentro-1"})
    a_las(10)
    assert cliente.post("/api/v1/carril/salida", json={"placa": "ABC123", "sede_id": 1}).json()["barrera"] == "ABIERTA"
    assert [v["placa"] for v in adentro(cliente)] == ["DEF456"]


def test_no_cuenta_ingresos_rechazados_ni_pendientes(cliente):
    entrar(cliente, "ABC123")
    entrar(cliente, "ABC123")  # anti-passback: queda cerrada
    entrar(cliente, "QWE789", confianza=0.4)  # pendiente de validación
    assert [v["placa"] for v in adentro(cliente)] == ["ABC123"]


def test_coincide_con_los_cupos(cliente):
    entrar(cliente, "ABC123")
    entrar(cliente, "DEF456")
    entrar(cliente, "XYZ12A")
    cupos = cliente.get("/api/v1/carril/cupos", params={"sede_id": 1}).json()
    ocupados = {c["tipo_vehiculo"]: c["ocupados"] for c in cupos}
    lista = adentro(cliente)
    assert ocupados == {
        "CARRO": sum(v["tipo_vehiculo"] == "CARRO" for v in lista),
        "MOTO": sum(v["tipo_vehiculo"] == "MOTO" for v in lista),
    }


def test_ultimos_ingresos_del_mas_reciente_al_mas_antiguo(cliente):
    for minuto, placa in enumerate(["AAA111", "BBB222", "CCC333"]):
        a_las(9, minuto)
        entrar(cliente, placa)
    r = cliente.get("/api/v1/carril/movimientos", params={"sede_id": 1, "tipo": "ENTRADA", "limite": 2})
    assert r.status_code == 200, r.text
    assert [m["placa"] for m in r.json()] == ["CCC333", "BBB222"]
    salidas = cliente.get("/api/v1/carril/movimientos", params={"sede_id": 1, "tipo": "SALIDA"}).json()
    assert salidas == []


def test_solo_el_operador_puede_consultar(cliente):
    token = emitir_token(Usuario("admin", "", Rol.ADMIN))
    r = cliente.get("/api/v1/carril/adentro", params={"sede_id": 1}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403
