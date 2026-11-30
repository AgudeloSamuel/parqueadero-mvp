"""HU-10: configuración de cupos por tipo de vehículo (solo ADMIN)."""
from collections.abc import Iterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi import Path as Ruta
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencias import requiere_rol
from app.application.administrar_cupos import AdministrarCupos, TipoSinCupo
from app.domain.cupo import CapacidadInvalida
from app.domain.usuario import Rol
from app.infrastructure import db
from app.infrastructure.cupos import CuposSQL, Disponibilidad

router = APIRouter(
    prefix="/admin", tags=["Administración"], dependencies=[Depends(requiere_rol(Rol.ADMIN))]
)

SedeId = Annotated[int, Query(gt=0, le=2_147_483_647)]


class CambioCupo(BaseModel):
    capacidad: int = Field(examples=[70])


def sesion_admin() -> Iterator[Session]:
    with Session(db.motor_db()) as sesion, sesion.begin():
        yield sesion


def obtener_cupos(sesion: Annotated[Session, Depends(sesion_admin, scope="function")]) -> AdministrarCupos:
    return AdministrarCupos(CuposSQL(sesion))


Administracion = Annotated[AdministrarCupos, Depends(obtener_cupos)]


@router.get("/cupos")
def listar_cupos(sede_id: SedeId, administracion: Administracion) -> list[Disponibilidad]:
    return administracion.listar(sede_id)


@router.put("/cupos/{tipo}")
def cambiar_cupo(
    tipo: Annotated[str, Ruta(min_length=1, max_length=12, examples=["MOTO"])],
    cambio: CambioCupo,
    sede_id: SedeId,
    administracion: Administracion,
) -> list[Disponibilidad]:
    try:
        return administracion.cambiar(tipo, cambio.capacidad, sede_id)
    except CapacidadInvalida as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except TipoSinCupo as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
