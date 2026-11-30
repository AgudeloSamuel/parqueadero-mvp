"""HU-10: configurar cupos por tipo de vehículo."""
from dataclasses import dataclass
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
from app.application.administrar_cupos import AdministrarCupos, TipoSinCupo
from app.domain.cupo import CapacidadInvalida, validar_capacidad
from app.domain.usuario import Rol, Usuario
from app.infrastructure import db, eventos
from app.infrastructure.seguridad import emitir_token
from app.main import app

AHORA = datetime(2026, 11, 27, 10, tzinfo=ZoneInfo("America/Bogota"))


@pytest.mark.parametrize(("capacidad", "ocupados"), [(30, 0), (20, 20), (0, 0)])
def test_capacidades_validas(capacidad, ocupados):
    validar_capacidad(capacidad, ocupados)


@pytest.mark.parametrize(
    ("capacidad", "ocupados", "mensaje"),
    [(-5, 0, "negativo"), (9, 10, "menor que la ocupación"), (20_000, 0, "mayor que 10.000")],
)
def test_capacidades_invalidas(capacidad, ocupados, mensaje):
    with pytest.raises(CapacidadInvalida, match=mensaje):
        validar_capacidad(capacidad, ocupados)


@dataclass
class Fila:
    tipo_vehiculo: str
    capacidad: int
    ocupados: int

    @property
    def disponibles(self) -> int:
        return max(0, self.capacidad - self.ocupados)


class CuposEnMemoria:
    def __init__(self) -> None:
        self.filas = {"CARRO": Fila("CARRO", 70, 12), "MOTO": Fila("MOTO", 20, 5)}
        self.bloqueados: list[str] = []

    def disponibles(self, sede_id):
        return list(self.filas.values())

    def bloquear(self, tipo):
        self.bloqueados.append(tipo)
        return self.filas[tipo].capacidad

    def cambiar_capacidad(self, tipo, capacidad):
        self.filas[tipo].capacidad = capacidad


def test_cambia_el_cupo_de_motos():
    memoria = CuposEnMemoria()
    resultado = AdministrarCupos(memoria).cambiar("moto", 30, 1)
    assert {f.tipo_vehiculo: f.capacidad for f in resultado}["MOTO"] == 30
    assert memoria.bloqueados == ["MOTO"]


def test_no_guarda_un_cupo_menor_que_la_ocupacion():
    memoria = CuposEnMemoria()
    with pytest.raises(CapacidadInvalida):
        AdministrarCupos(memoria).cambiar("CARRO", 5, 1)
    assert memoria.filas["CARRO"].capacidad == 70


def test_tipo_desconocido():
    with pytest.raises(TipoSinCupo):
        AdministrarCupos(CuposEnMemoria()).cambiar("BUS", 5, 1)


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    motor = create_engine(f"sqlite:///{tmp_path / 'cupos.db'}")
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


def capacidades(respuesta) -> dict[str, int]:
    return {fila["tipo_vehiculo"]: fila["capacidad"] for fila in respuesta.json()}


def test_admin_cambia_el_cupo_y_el_carril_lo_ve_de_inmediato(cliente):
    respuesta = cliente.put("/api/v1/admin/cupos/MOTO", params={"sede_id": 1}, json={"capacidad": 30},
                            headers=como(Rol.ADMIN))
    assert respuesta.status_code == 200, respuesta.text
    assert capacidades(respuesta)["MOTO"] == 30
    carril_cupos = cliente.get("/api/v1/carril/cupos", params={"sede_id": 1}, headers=como(Rol.OPERADOR))
    assert capacidades(carril_cupos)["MOTO"] == 30


def test_rechaza_cupo_negativo(cliente):
    respuesta = cliente.put("/api/v1/admin/cupos/CARRO", params={"sede_id": 1}, json={"capacidad": -5},
                            headers=como(Rol.ADMIN))
    assert respuesta.status_code == 422
    assert "negativo" in respuesta.json()["detail"]


def test_rechaza_cupo_menor_que_la_ocupacion(cliente):
    for placa in ("ABC123", "DEF456"):
        entrada = cliente.post("/api/v1/carril/entrada", json={"placa": placa, "confianza": 0.95, "sede_id": 1},
                               headers=como(Rol.OPERADOR))
        assert entrada.json()["barrera"] == "ABIERTA"
    respuesta = cliente.put("/api/v1/admin/cupos/CARRO", params={"sede_id": 1}, json={"capacidad": 1},
                            headers=como(Rol.ADMIN))
    assert respuesta.status_code == 422
    assert "2 vehículos adentro" in respuesta.json()["detail"]
    listado = cliente.get("/api/v1/admin/cupos", params={"sede_id": 1}, headers=como(Rol.ADMIN))
    assert capacidades(listado)["CARRO"] == 70


def test_el_operador_no_puede_cambiar_cupos(cliente):
    respuesta = cliente.put("/api/v1/admin/cupos/MOTO", params={"sede_id": 1}, json={"capacidad": 30},
                            headers=como(Rol.OPERADOR))
    assert respuesta.status_code == 403
