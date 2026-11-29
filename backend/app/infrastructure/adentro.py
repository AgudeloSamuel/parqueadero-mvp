"""Qué vehículos están en el parqueadero y cuáles fueron los últimos movimientos."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.infrastructure.db import CobroDB, EventoDB

BOGOTA = ZoneInfo("America/Bogota")


@dataclass(frozen=True)
class VehiculoAdentro:
    evento_id: int
    placa: str
    tipo_vehiculo: str | None
    entrada: datetime
    cobro_valor: int | None
    cobro_estado: str | None


def _en_bogota(fecha: datetime) -> datetime:
    # SQLite devuelve fechas sin zona; PostgreSQL las devuelve con zona.
    return fecha.replace(tzinfo=BOGOTA) if fecha.tzinfo is None else fecha.astimezone(BOGOTA)


def vehiculos_adentro(sede_id: int, sesion: Session) -> list[VehiculoAdentro]:
    """Placas cuyo último movimiento con barrera abierta fue una entrada.

    Es la misma regla que usan los cupos (HU-08), así que la lista y el conteo coinciden.
    """
    fecha_movimiento = func.coalesce(EventoDB.validada_en, EventoDB.fecha_hora)
    ultimo = (
        select(
            EventoDB.id,
            EventoDB.tipo,
            EventoDB.placa,
            EventoDB.tipo_vehiculo,
            EventoDB.validada_en,
            EventoDB.fecha_hora,
            fecha_movimiento.label("fecha"),
            func.row_number().over(
                partition_by=EventoDB.placa,
                order_by=(fecha_movimiento.desc(), EventoDB.id.desc()),
            ).label("orden"),
        )
        .where(
            EventoDB.sede_id == sede_id,
            EventoDB.barrera == "ABIERTA",
            EventoDB.tipo.in_(("ENTRADA", "SALIDA")),
            EventoDB.placa.is_not(None),
        )
        .subquery()
    )
    filas = sesion.execute(
        select(
            ultimo.c.id, ultimo.c.placa, ultimo.c.tipo_vehiculo, ultimo.c.validada_en, ultimo.c.fecha_hora
        )
        .where(ultimo.c.orden == 1, ultimo.c.tipo == "ENTRADA")
        .order_by(ultimo.c.fecha.desc(), ultimo.c.id.desc())
    ).all()

    vehiculos = []
    for evento_id, placa, tipo, validada_en, fecha_hora in filas:
        entrada = _en_bogota(validada_en or fecha_hora)
        cobro = sesion.execute(
            select(CobroDB.valor, CobroDB.estado).where(
                CobroDB.placa == placa,
                CobroDB.sede_id == sede_id,
                CobroDB.dia_operativo == entrada.date(),
            )
        ).first()
        vehiculos.append(
            VehiculoAdentro(
                evento_id, placa, tipo, entrada,
                cobro.valor if cobro else None, cobro.estado if cobro else None,
            )
        )
    return vehiculos


def ultimos_movimientos(sede_id: int, tipo: str, limite: int, sesion: Session) -> list[EventoDB]:
    """Los movimientos más recientes de un carril, del más nuevo al más antiguo."""
    return list(
        sesion.scalars(
            select(EventoDB)
            .where(EventoDB.sede_id == sede_id, EventoDB.tipo == tipo)
            .order_by(EventoDB.fecha_hora.desc(), EventoDB.id.desc())
            .limit(limite)
        )
    )
