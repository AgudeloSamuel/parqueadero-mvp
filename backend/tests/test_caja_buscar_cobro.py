"""Caja: buscar el cobro del día por placa (apoyo a HU-05 para la pantalla de caja)."""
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
from app.application.buscar_cobro import BuscarCobroCaja, CobroNoEncontrado
from app.domain.cobro import Cobro
from app.domain.usuario import Rol, Usuario
from app.infrastructure import db, eventos
from app.infrastructure.seguridad import emitir_token
from app.main import app

BOGOTA = ZoneInfo("America/Bogota")
AHORA = datetime(2026, 11, 27, 10, tzinfo=BOGOTA)


class CobrosEnMemoria:
    def __init__(self, *cobros: Cobro) -> None:
        self.cobros = list(cobros)

    def buscar_del_dia(self, placa, sede_id, dia):
        return next(
            (c for c in self.cobros if (c.placa, c.sede_id, c.dia_operativo) == (placa, sede_id, dia)),
            None,
        )


def un_cobro(dia: int) -> Cobro:
    return Cobro("ABC123", 1, datetime(2026, 11, dia).date(), "CARRO", 1, 3850, "PENDIENTE",
                 datetime(2026, 11, dia, 22, tzinfo=BOGOTA), id=dia)


def test_usa_el_dia_de_la_entrada_si_el_carro_sigue_adentro():
    ahora = datetime(2026, 11, 28, 0, 40, tzinfo=BOGOTA)
    entrada = datetime(2026, 11, 27, 22, 0, tzinfo=BOGOTA)
    busqueda = BuscarCobroCaja(CobrosEnMemoria(un_cobro(27)), lambda p, s: entrada, lambda: ahora)
    assert busqueda.ejecutar("ABC123", 1).id == 27


def test_sin_cobro_del_dia_avisa():
    busqueda = BuscarCobroCaja(CobrosEnMemoria(), lambda p, s: None, lambda: AHORA)
    with pytest.raises(CobroNoEncontrado, match="ABC123"):
        busqueda.ejecutar("ABC123", 1)


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    motor = create_engine(f"sqlite:///{tmp_path / 'caja.db'}")
    monkeypatch.setattr(db, "motor_db", lambda: motor)
    monkeypatch.setattr(eventos, "motor_db", lambda: motor)
    monkeypatch.setenv("JWT_SECRET", token_hex(32))
    monkeypatch.setenv("UMBRAL_CONFIANZA", "0.80")
    monkeypatch.setenv("LECTOR_PLACAS", "simulador")
    monkeypatch.setattr(carril, "ahora_bogota", lambda: AHORA)
    try:
        command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
        with TestClient(app) as cliente:
            yield cliente
    finally:
        motor.dispose()


def como(rol: Rol) -> dict[str, str]:
    return {"Authorization": f"Bearer {emitir_token(Usuario(rol.value.lower(), '', rol))}"}


def test_la_caja_encuentra_el_cobro_y_ve_el_pago(cliente):
    operador = como(Rol.OPERADOR)
    entrada = cliente.post("/api/v1/carril/entrada", json={"placa": "ABC123", "confianza": 0.95, "sede_id": 1},
                           headers=operador)
    assert entrada.status_code == 201

    respuesta = cliente.get("/api/v1/cobros/por-placa/abc-123", params={"sede_id": 1}, headers=operador)
    assert respuesta.status_code == 200
    cobro = respuesta.json()
    assert (cobro["placa"], cobro["valor"], cobro["estado"]) == ("ABC123", 3850, "PENDIENTE")

    pago = cliente.post(f"/api/v1/cobros/{cobro['id']}/pagos",
                        headers={**operador, "Idempotency-Key": "caja-prueba-1"})
    assert pago.status_code == 201
    despues = cliente.get("/api/v1/cobros/por-placa/ABC123", params={"sede_id": 1}, headers=operador)
    assert despues.json()["estado"] == "PAGADO"


def test_placa_sin_cobro_da_404(cliente):
    respuesta = cliente.get("/api/v1/cobros/por-placa/XYZ987", params={"sede_id": 1},
                            headers=como(Rol.OPERADOR))
    assert respuesta.status_code == 404
    assert "XYZ987" in respuesta.json()["detail"]


def test_solo_el_operador_usa_la_caja(cliente):
    respuesta = cliente.get("/api/v1/cobros/por-placa/ABC123", params={"sede_id": 1},
                            headers=como(Rol.ADMIN))
    assert respuesta.status_code == 403
