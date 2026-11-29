"""HU-11: consultar eventos y cobros con filtros y paginación."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from math import ceil
from typing import Generic, Protocol, TypeVar

T = TypeVar("T")

TAMANO_MAXIMO = 100


class FiltroInvalido(ValueError):
    pass


@dataclass(frozen=True)
class Filtro:
    placa: str | None = None
    desde: date | None = None
    hasta: date | None = None
    estado: str | None = None
    sede_id: int | None = None
    pagina: int = 1
    tamano: int = 20

    def validar(self) -> Filtro:
        if self.desde and self.hasta and self.desde > self.hasta:
            raise FiltroInvalido("La fecha inicial no puede ser mayor que la fecha final")
        if self.pagina < 1:
            raise FiltroInvalido("La página debe ser 1 o mayor")
        if not 1 <= self.tamano <= TAMANO_MAXIMO:
            raise FiltroInvalido(f"El tamaño de página debe estar entre 1 y {TAMANO_MAXIMO}")
        return self

    @property
    def salto(self) -> int:
        return (self.pagina - 1) * self.tamano


@dataclass(frozen=True)
class Pagina(Generic[T]):
    items: list[T]
    total: int
    pagina: int
    tamano: int

    @property
    def paginas(self) -> int:
        return max(1, ceil(self.total / self.tamano))


class FuenteConsultas(Protocol):
    def eventos(self, filtro: Filtro) -> tuple[list, int]: ...

    def cobros(self, filtro: Filtro) -> tuple[list, int]: ...


class ConsultarOperacion:
    def __init__(self, fuente: FuenteConsultas) -> None:
        self.fuente = fuente

    def eventos(self, filtro: Filtro) -> Pagina:
        items, total = self.fuente.eventos(filtro.validar())
        return Pagina(items, total, filtro.pagina, filtro.tamano)

    def cobros(self, filtro: Filtro) -> Pagina:
        items, total = self.fuente.cobros(filtro.validar())
        return Pagina(items, total, filtro.pagina, filtro.tamano)
