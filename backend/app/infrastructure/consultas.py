"""Consultas de solo lectura sobre eventos y cobros (HU-11)."""
from __future__ import annotations

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.application.consultar import Filtro
from app.infrastructure import db

BOGOTA = ZoneInfo("America/Bogota")


def _inicio(dia) -> datetime:
    return datetime.combine(dia, time(0), BOGOTA)


class ConsultasSQL:
    def __init__(self, sesion: Session) -> None:
        self.sesion = sesion

    def _paginar(self, consulta, orden, filtro: Filtro):
        total = self.sesion.scalar(select(func.count()).select_from(consulta.subquery()))
        filas = self.sesion.scalars(
            consulta.order_by(*orden).offset(filtro.salto).limit(filtro.tamano)
        ).all()
        return filas, total or 0

    def eventos(self, filtro: Filtro):
        e = db.EventoDB
        consulta = select(e)
        if filtro.placa:
            consulta = consulta.where(e.placa == filtro.placa)
        if filtro.sede_id:
            consulta = consulta.where(e.sede_id == filtro.sede_id)
        if filtro.desde:
            consulta = consulta.where(e.fecha_hora >= _inicio(filtro.desde))
        if filtro.hasta:
            consulta = consulta.where(e.fecha_hora < _inicio(filtro.hasta + timedelta(days=1)))
        if filtro.estado:
            consulta = consulta.where(e.barrera == filtro.estado)
        return self._paginar(consulta, (e.fecha_hora.desc(), e.id.desc()), filtro)

    def cobros(self, filtro: Filtro):
        c = db.CobroDB
        consulta = select(c)
        if filtro.placa:
            consulta = consulta.where(c.placa == filtro.placa)
        if filtro.sede_id:
            consulta = consulta.where(c.sede_id == filtro.sede_id)
        if filtro.desde:
            consulta = consulta.where(c.dia_operativo >= filtro.desde)
        if filtro.hasta:
            consulta = consulta.where(c.dia_operativo <= filtro.hasta)
        if filtro.estado:
            consulta = consulta.where(c.estado == filtro.estado)
        return self._paginar(consulta, (c.dia_operativo.desc(), c.creado_en.desc(), c.id.desc()), filtro)
