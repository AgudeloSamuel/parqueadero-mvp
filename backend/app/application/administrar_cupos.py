"""HU-10: el administrador define la capacidad por tipo de vehículo."""
from __future__ import annotations

from typing import Protocol

from app.domain.cupo import validar_capacidad


class TipoSinCupo(LookupError):
    pass


class Disponible(Protocol):
    tipo_vehiculo: str
    capacidad: int
    ocupados: int
    disponibles: int


class CuposAdministrables(Protocol):
    def disponibles(self, sede_id: int) -> list[Disponible]: ...

    def bloquear(self, tipo: str) -> int: ...

    def cambiar_capacidad(self, tipo: str, capacidad: int) -> None: ...


class AdministrarCupos:
    def __init__(self, cupos: CuposAdministrables) -> None:
        self.cupos = cupos

    def listar(self, sede_id: int) -> list[Disponible]:
        return self.cupos.disponibles(sede_id)

    def cambiar(self, tipo: str, capacidad: int, sede_id: int) -> list[Disponible]:
        tipo = tipo.upper()
        if not any(c.tipo_vehiculo == tipo for c in self.cupos.disponibles(sede_id)):
            raise TipoSinCupo(f"No hay cupos para el tipo de vehículo {tipo}")
        # Se bloquea el cupo para que no entre un vehículo mientras se valida el cambio.
        self.cupos.bloquear(tipo)
        actual = next(c for c in self.cupos.disponibles(sede_id) if c.tipo_vehiculo == tipo)
        validar_capacidad(capacidad, actual.ocupados)
        self.cupos.cambiar_capacidad(tipo, capacidad)
        return self.cupos.disponibles(sede_id)
