"""HU-12: alerta anti-passback en el carril de entrada."""
from datetime import datetime
from pathlib import Path
from secrets import token_hex
from zoneinfo import ZoneInfo

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.api import carril
from app.application.registrar_ingreso import ValidarAntiPassback, anti_passback_activo
from app.domain.ingreso import LecturaPlaca
from app.domain.usuario import Rol, Usuario
from app.infrastructure import db, eventos
from app.infrastructure.seguridad import emitir_token
from app.main import app

BOGOTA = ZoneInfo("America/Bogota")
AHORA = datetime(2026, 11, 27, 10, tzinfo=BOGOTA)


def test_bloquea_una_placa_que_figura_adentro():
    validar = ValidarAntiPassback(lambda placa, sede: AHORA)
    decision = validar(LecturaPlaca("ABC123", 0.95, 1), AHORA)
    assert (decision.barrera, decision.motivo) == ("CERRADA", ValidarAntiPassback.MOTIVO)


def test_deja_pasar_una_placa_que_ya_salio():
    assert ValidarAntiPassback(lambda placa, sede: None)(LecturaPlaca("ABC123", 0.95, 1), AHORA) is None


@pytest.mark.parametrize(("valor", "activo"), [(None, True), ("activo", True), ("inactivo", False), ("0", False)])
def test_se_puede_apagar_por_configuracion(valor, activo):
    assert anti_passback_activo(valor) is activo


@pytest.fixture
def motor(tmp_path, monkeypatch):
    motor = create_engine(f"sqlite:///{tmp_path / 'antipassback.db'}")
    monkeypatch.setattr(db, "motor_db", lambda: motor)
    monkeypatch.setattr(eventos, "motor_db", lambda: motor)
    try:
        command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
        yield motor
    finally:
        motor.dispose()


@pytest.fixture
def cliente(motor, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", token_hex(32))
    monkeypatch.setenv("UMBRAL_CONFIANZA", "0.80")
    monkeypatch.setenv("LECTOR_PLACAS", "simulador")
    monkeypatch.delenv("ANTI_PASSBACK", raising=False)
    monkeypatch.setattr(carril, "ahora_bogota", lambda: AHORA)
    token = emitir_token(Usuario("operador", "", Rol.OPERADOR))
    with TestClient(app, headers={"Authorization": f"Bearer {token}"}) as cliente:
        yield cliente


def entrar(cliente, placa="ABC123"):
    r = cliente.post("/api/v1/carril/entrada", json={"placa": placa, "confianza": 0.95, "sede_id": 1})
    assert r.status_code == 201, r.text
    return r.json()


def test_segundo_ingreso_sin_salida_queda_rechazado_y_registrado(cliente, motor):
    assert entrar(cliente)["barrera"] == "ABIERTA"
    rechazo = entrar(cliente)
    assert (rechazo["barrera"], rechazo["motivo"]) == ("CERRADA", ValidarAntiPassback.MOTIVO)
    assert "cobro" not in rechazo
    with Session(motor) as sesion:
        filas = sesion.scalars(select(db.EventoDB).order_by(db.EventoDB.id)).all()
    assert [(f.tipo, f.barrera) for f in filas] == [("ENTRADA", "ABIERTA"), ("ENTRADA", "CERRADA")]


def test_despues_de_salir_puede_volver_a_entrar(cliente):
    cobro = entrar(cliente)["cobro"]
    cliente.post(f"/api/v1/cobros/{cobro['id']}/pagos", headers={"Idempotency-Key": "caja-hu12-1"})
    assert cliente.post("/api/v1/carril/salida", json={"placa": "ABC123", "sede_id": 1}).json()["barrera"] == "ABIERTA"
    assert entrar(cliente)["barrera"] == "ABIERTA"


def test_otra_placa_no_se_ve_afectada(cliente):
    entrar(cliente, "ABC123")
    assert entrar(cliente, "DEF456")["barrera"] == "ABIERTA"
