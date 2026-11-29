"""Caja: encontrar el cobro que debe pagar un vehículo (HU-05)."""
from __future__ import annotations

from collections.abc import Callable
from datetime import datetime

from app.domain.cobro import Cobro
from app.domain.puertos import RepositorioCobros


class CobroNoEncontrado(Exception):
    pass


class BuscarCobroCaja:
    """Busca el cobro del día en que entró el vehículo.

    Si el carro sigue adentro después de medianoche, su cobro es el del día de la
    entrada (igual que en la salida). Si ya salió, se usa el día actual.
    """

    def __init__(
        self,
        cobros: RepositorioCobros,
        ultima_entrada: Callable[[str, int], datetime | None],
        ahora: Callable[[], datetime],
    ) -> None:
        self.cobros = cobros
        self.ultima_entrada = ultima_entrada
        self.ahora = ahora

    def ejecutar(self, placa: str, sede_id: int) -> Cobro:
        ahora = self.ahora()
        entrada = self.ultima_entrada(placa, sede_id)
        dia = ahora.date() if entrada is None else entrada.astimezone(ahora.tzinfo).date()
        cobro = self.cobros.buscar_del_dia(placa, sede_id, dia)
        if cobro is None:
            raise CobroNoEncontrado(f"No hay un cobro del día para la placa {placa}")
        return cobro
