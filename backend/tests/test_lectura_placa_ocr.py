"""HU-13: cómo se escoge la placa entre los textos que lee el OCR."""
from io import BytesIO

import pytest
from PIL import Image

from app.infrastructure.lectores import elegir_placa, preparar_imagen


def caja(x, y, ancho=100, alto=40):
    return [[x, y], [x + ancho, y], [x + ancho, y + alto], [x, y + alto]]


def test_toma_la_placa_completa():
    assert elegir_placa([(caja(0, 0), "ABC 123", 0.93)]) == ("ABC123", 0.93)


def test_une_letras_y_numeros_leidos_por_aparte():
    lecturas = [(caja(130, 2), "123", 0.88), (caja(0, 0), "ABC", 0.97)]
    assert elegir_placa(lecturas) == ("ABC123", 0.88)


def test_ignora_el_nombre_de_la_ciudad():
    lecturas = [(caja(0, 0, 260, 60), "KLM-456", 0.9), (caja(40, 80, 180, 20), "BOGOTA D.C.", 0.99)]
    assert elegir_placa(lecturas) == ("KLM456", 0.9)


@pytest.mark.parametrize(("texto", "placa"), [("ABC1O3", "ABC103"), ("A8C123", "ABC123"), ("XYZI2A", "XYZ12A")])
def test_corrige_una_confusion_y_baja_un_poco_la_confianza(texto, placa):
    leida, confianza = elegir_placa([(caja(0, 0), texto, 0.9)])
    assert leida == placa
    assert confianza == pytest.approx(0.855)


def test_no_inventa_placas_con_varias_correcciones():
    assert elegir_placa([(caja(0, 0), "BOGOTA", 0.99)]) == (None, 0.0)


def test_prefiere_la_lectura_sin_correcciones():
    lecturas = [(caja(0, 0), "ABC123", 0.86), (caja(0, 60), "ABC1Z3", 0.88)]
    assert elegir_placa(lecturas) == ("ABC123", 0.86)


def test_moto():
    assert elegir_placa([(caja(0, 0), "ABC12D", 0.9)]) == ("ABC12D", 0.9)


def test_sin_texto():
    assert elegir_placa([]) == (None, 0.0)


def test_prepara_la_imagen_en_grises_y_la_agranda():
    original = Image.new("RGB", (300, 100), "white")
    preparada = Image.open(BytesIO(preparar_imagen(original)))
    assert preparada.mode == "L"
    assert preparada.size == (900, 300)
