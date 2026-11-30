import io
import os
from functools import lru_cache
from threading import Lock
from typing import Literal, overload

from PIL import Image, ImageOps

from app.domain.ingreso import LecturaInvalida, LecturaPlaca
from app.domain.vehiculo import Clasificador, normalizar_placa

_candado_ocr = Lock()
_clasificador = Clasificador()


class OCRNoDisponible(RuntimeError):
    pass


class LectorCamaraDesactivado(ValueError):
    pass


class LectorSimulado:
    def leer(self, placa: str, confianza: float, sede_id: int) -> LecturaPlaca:
        return LecturaPlaca(normalizar_placa(placa), confianza, sede_id)


@lru_cache(maxsize=1)
def motor_easyocr():
    from easyocr import Reader

    return Reader(["en"], gpu=False, verbose=False)


# Letras y números que el OCR suele confundir en una placa.
A_NUMERO = {"O": "0", "Q": "0", "D": "0", "U": "0", "I": "1", "L": "1", "Z": "2", "S": "5", "B": "8", "G": "6", "T": "7"}
A_LETRA = {"0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G", "7": "T", "4": "A"}
PENALIZACION_CORRECCION = 0.95


def _ajustar_a_placa(texto: str) -> tuple[str, int] | None:
    """Corrige confusiones típicas del OCR (O/0, I/1, S/5...) según la posición.

    Las tres primeras posiciones de una placa colombiana son letras y la cuarta y
    la quinta son números. La sexta decide si es carro (número) o moto (letra).
    Devuelve la placa corregida y cuántos caracteres se cambiaron.
    """
    if len(texto) != 6:
        return None
    caracteres = list(texto)
    cambios = 0
    for i in range(3):
        if caracteres[i].isdigit():
            if caracteres[i] not in A_LETRA:
                return None
            caracteres[i] = A_LETRA[caracteres[i]]
            cambios += 1
    for i in (3, 4):
        if caracteres[i].isalpha():
            if caracteres[i] not in A_NUMERO:
                return None
            caracteres[i] = A_NUMERO[caracteres[i]]
            cambios += 1
    placa = "".join(caracteres)
    return (placa, cambios) if _clasificador.clasificar(placa) is not None else None


def _en_orden_de_lectura(lecturas):
    """Ordena los textos por renglones, de arriba abajo y de izquierda a derecha."""
    if any(not lectura[0] for lectura in lecturas):
        return list(lecturas)

    def medidas(lectura):
        ys = [punto[1] for punto in lectura[0]]
        return (min(ys) + max(ys)) / 2, max(ys) - min(ys), min(punto[0] for punto in lectura[0])

    renglones: list[list] = []
    for lectura in sorted(lecturas, key=lambda l: medidas(l)[0]):
        centro, alto, _ = medidas(lectura)
        if renglones:
            c_ant, a_ant, _ = medidas(renglones[-1][-1])
            if abs(centro - c_ant) < max(alto, a_ant) / 2:
                renglones[-1].append(lectura)
                continue
        renglones.append([lectura])
    return [l for renglon in renglones for l in sorted(renglon, key=lambda l: medidas(l)[2])]


def elegir_placa(lecturas) -> tuple[str | None, float]:
    """Escoge la placa más confiable entre los textos que encontró el OCR.

    Además de cada texto por separado, prueba unir textos vecinos (el OCR a veces
    lee "ABC" y "123" por aparte) y buscar la placa dentro de textos más largos.
    Se acepta como máximo un carácter corregido, y la corrección baja la confianza.
    """
    piezas = []
    for _, texto, confianza in _en_orden_de_lectura(lecturas):
        limpio = "".join(c for c in normalizar_placa(texto) if c.isalnum())
        if limpio and 0 <= float(confianza) <= 1:
            piezas.append((limpio, float(confianza)))

    candidatos = list(piezas)
    for (a, ca), (b, cb) in zip(piezas, piezas[1:]):
        candidatos.append((a + b, min(ca, cb)))

    mejor: tuple[str | None, float] = (None, 0.0)
    for texto, confianza in candidatos:
        for inicio in range(max(1, len(texto) - 5)):
            ajuste = _ajustar_a_placa(texto[inicio:inicio + 6])
            if ajuste is None or ajuste[1] > 1:
                continue
            placa, cambios = ajuste
            puntaje = round(confianza * PENALIZACION_CORRECCION**cambios, 4)
            if puntaje > mejor[1]:
                mejor = (placa, puntaje)
    return mejor


def preparar_imagen(archivo: Image.Image) -> bytes:
    """Deja la foto lista para el OCR: derecha, en grises, con contraste y buen tamaño."""
    imagen = ImageOps.exif_transpose(archivo).convert("L")
    imagen = ImageOps.autocontrast(imagen, cutoff=1)
    if imagen.width < 900:
        escala = 900 / imagen.width
        imagen = imagen.resize((900, max(1, round(imagen.height * escala))), Image.Resampling.LANCZOS)
    imagen.thumbnail((1920, 1920))
    contenido = io.BytesIO()
    imagen.save(contenido, format="PNG")
    return contenido.getvalue()


class LectorOCR:
    def leer(self, imagen: bytes, sede_id: int) -> LecturaPlaca:
        try:
            with Image.open(io.BytesIO(imagen), formats=["PNG", "JPEG"]) as archivo:
                if archivo.width * archivo.height > 12_000_000:
                    raise LecturaInvalida("La imagen supera los 12 megapíxeles")
                preparada = preparar_imagen(archivo)
        except (OSError, SyntaxError, Image.DecompressionBombError) as exc:
            raise LecturaInvalida("La imagen debe ser un PNG o JPEG válido") from exc

        try:
            with _candado_ocr:
                lecturas = motor_easyocr().readtext(
                    preparada,
                    allowlist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -",
                )
        except (ImportError, OSError, RuntimeError) as exc:
            raise OCRNoDisponible("EasyOCR no está disponible") from exc

        placa, confianza = elegir_placa(lecturas)
        return LecturaPlaca(placa, confianza, sede_id)


class FabricaLector:
    @overload
    @staticmethod
    def crear(origen: Literal["simulador"]) -> LectorSimulado: ...

    @overload
    @staticmethod
    def crear(origen: Literal["camara"]) -> LectorOCR: ...

    @overload
    @staticmethod
    def crear(origen: None = None) -> LectorSimulado | LectorOCR: ...

    @staticmethod
    def crear(origen: Literal["simulador", "camara"] | None = None) -> LectorSimulado | LectorOCR:
        modo = origen or os.environ.get("LECTOR_PLACAS", "camara")
        if modo == "simulador":
            return LectorSimulado()
        if modo == "camara":
            return LectorOCR()
        raise OCRNoDisponible("LECTOR_PLACAS debe ser camara o simulador")

    @staticmethod
    def para_imagen() -> LectorOCR:
        lector = FabricaLector.crear()
        if isinstance(lector, LectorSimulado):
            raise LectorCamaraDesactivado(
                "El lector está en modo simulador. Usa POST /api/v1/carril/entrada."
            )
        return lector
