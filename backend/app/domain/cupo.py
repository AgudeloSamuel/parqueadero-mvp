"""Reglas de la capacidad del parqueadero (HU-10)."""
from __future__ import annotations

CAPACIDAD_MAXIMA = 10_000


class CapacidadInvalida(ValueError):
    pass


def validar_capacidad(capacidad: int, ocupados: int) -> None:
    """La capacidad no puede ser negativa ni dejar por fuera a los vehículos que ya están adentro."""
    if capacidad < 0:
        raise CapacidadInvalida("El cupo no puede ser negativo")
    if capacidad > CAPACIDAD_MAXIMA:
        raise CapacidadInvalida(f"El cupo no puede ser mayor que {CAPACIDAD_MAXIMA:,}".replace(",", "."))
    if capacidad < ocupados:
        raise CapacidadInvalida(
            f"El cupo no puede ser menor que la ocupación actual ({ocupados} vehículos adentro)"
        )
