"""HU-11: consulta de eventos y cobros (solo ADMIN)."""
from collections.abc import Iterator
from datetime import date, datetime
from typing import Annotated, Generic, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.dependencias import requiere_rol
from app.application.consultar import TAMANO_MAXIMO, ConsultarOperacion, Filtro, FiltroInvalido
from app.domain.usuario import Rol
from app.domain.vehiculo import normalizar_placa
from app.infrastructure import db
from app.infrastructure.consultas import ConsultasSQL

router = APIRouter(
    prefix="/consultas", tags=["Consultas"], dependencies=[Depends(requiere_rol(Rol.ADMIN))]
)

T = TypeVar("T")


class EventoVista(BaseModel):
    id: int
    tipo: str
    placa: str | None
    tipo_vehiculo: str | None
    fecha_hora: datetime
    sede_id: int
    barrera: str
    motivo: str
    lectura_manual: bool
    validada_por: str | None


class CobroVista(BaseModel):
    id: int
    placa: str
    sede_id: int
    dia_operativo: date
    tipo_vehiculo: str
    valor: int
    estado: str
    creado_en: datetime


class PaginaVista(BaseModel, Generic[T]):
    items: list[T]
    total: int
    pagina: int
    paginas: int
    tamano: int


def sesion_consultas() -> Iterator[Session]:
    with Session(db.motor_db()) as sesion:
        yield sesion


def obtener_consultas(
    sesion: Annotated[Session, Depends(sesion_consultas, scope="function")],
) -> ConsultarOperacion:
    return ConsultarOperacion(ConsultasSQL(sesion))


Consultas = Annotated[ConsultarOperacion, Depends(obtener_consultas)]


def obtener_filtro(
    placa: Annotated[str | None, Query(max_length=20)] = None,
    desde: date | None = None,
    hasta: date | None = None,
    estado: Annotated[str | None, Query(max_length=24)] = None,
    sede_id: Annotated[int | None, Query(gt=0, le=2_147_483_647)] = None,
    pagina: Annotated[int, Query(ge=1)] = 1,
    tamano: Annotated[int, Query(ge=1, le=TAMANO_MAXIMO)] = 20,
) -> Filtro:
    return Filtro(
        placa=normalizar_placa(placa) or None if placa else None,
        desde=desde,
        hasta=hasta,
        estado=estado.upper() if estado else None,
        sede_id=sede_id,
        pagina=pagina,
        tamano=tamano,
    )


FiltroConsulta = Annotated[Filtro, Depends(obtener_filtro)]


def _vista(pagina, modelo):
    return {
        "items": [modelo.model_validate(fila, from_attributes=True) for fila in pagina.items],
        "total": pagina.total,
        "pagina": pagina.pagina,
        "paginas": pagina.paginas,
        "tamano": pagina.tamano,
    }


@router.get("/eventos")
def consultar_eventos(filtro: FiltroConsulta, consultas: Consultas) -> PaginaVista[EventoVista]:
    """Ingresos y salidas, del más reciente al más antiguo. `estado` filtra por barrera."""
    try:
        return _vista(consultas.eventos(filtro), EventoVista)
    except FiltroInvalido as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/cobros")
def consultar_cobros(filtro: FiltroConsulta, consultas: Consultas) -> PaginaVista[CobroVista]:
    """Cobros por día, del más reciente al más antiguo. `estado` filtra por estado del cobro."""
    try:
        return _vista(consultas.cobros(filtro), CobroVista)
    except FiltroInvalido as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
