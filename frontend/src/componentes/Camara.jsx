import { useEffect, useRef, useState } from "react";
import { Camera, CameraSlash, Aperture } from "@phosphor-icons/react";

// HU-13: muestra la cámara del PC en vivo y captura la placa.
// Solo se envía lo que está dentro del recuadro guía (con un margen), agrandado,
// para que el OCR no se confunda con el fondo. Se entrega como JPG para
// POST /carril/entrada/imagen.
const MENSAJES = {
  NotAllowedError: "No diste permiso para usar la cámara. Actívalo en el navegador y vuelve a intentarlo.",
  NotFoundError: "No se encontró ninguna cámara conectada.",
};

const MARGEN = 0.12; // aire alrededor del recuadro, por si la placa queda un poco afuera
const ANCHO_SALIDA = 1200;

// Calcula qué parte del video (en píxeles reales) corresponde al recuadro guía.
// El video se muestra con object-fit: cover, así que puede estar recortado en pantalla.
export function zonaDeLaGuia(video, marco, guia) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const m = marco?.getBoundingClientRect();
  const g = guia?.getBoundingClientRect();
  if (!vw || !vh || !m?.width || !g?.width) return { x: 0, y: 0, ancho: vw || 640, alto: vh || 480 };

  const escala = Math.max(m.width / vw, m.height / vh);
  const desfaseX = (m.width - vw * escala) / 2;
  const desfaseY = (m.height - vh * escala) / 2;
  const margenX = g.width * MARGEN;
  const margenY = g.height * MARGEN;
  const x = (g.left - m.left - margenX - desfaseX) / escala;
  const y = (g.top - m.top - margenY - desfaseY) / escala;
  const ancho = (g.width + 2 * margenX) / escala;
  const alto = (g.height + 2 * margenY) / escala;

  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  return {
    x: Math.round(x0),
    y: Math.round(y0),
    ancho: Math.round(Math.min(vw - x0, ancho - (x0 - x))),
    alto: Math.round(Math.min(vh - y0, alto - (y0 - y))),
  };
}

export default function Camara({ onCaptura, deshabilitado }) {
  const video = useRef(null);
  const marco = useRef(null);
  const guia = useRef(null);
  const flujo = useRef(null);
  const [encendida, setEncendida] = useState(false);
  const [error, setError] = useState("");

  function apagar() {
    flujo.current?.getTracks().forEach((pista) => pista.stop());
    flujo.current = null;
    setEncendida(false);
  }

  // Al salir de la pantalla se apaga la cámara.
  useEffect(() => apagar, []);

  async function encender() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador no permite usar la cámara.");
      return;
    }
    try {
      flujo.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      video.current.srcObject = flujo.current;
      await video.current.play();
      setEncendida(true);
    } catch (e) {
      apagar();
      setError(MENSAJES[e.name] ?? "No se pudo encender la cámara.");
    }
  }

  function capturar() {
    const v = video.current;
    const zona = zonaDeLaGuia(v, marco.current, guia.current);
    const escala = Math.max(1, ANCHO_SALIDA / zona.ancho);
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(zona.ancho * escala);
    lienzo.height = Math.round(zona.alto * escala);
    const contexto = lienzo.getContext("2d");
    contexto.imageSmoothingQuality = "high";
    contexto.drawImage(v, zona.x, zona.y, zona.ancho, zona.alto, 0, 0, lienzo.width, lienzo.height);
    lienzo.toBlob(
      (foto) => onCaptura(new File([foto], "placa.jpg", { type: "image/jpeg" })),
      "image/jpeg",
      0.95,
    );
  }

  return (
    <div className="camara">
      <div className="camara-marco" ref={marco}>
        <video ref={video} className="camara-video" muted playsInline hidden={!encendida} aria-label="Cámara en vivo" />
        {encendida ? (
          <>
            <span className="camara-guia" ref={guia} aria-hidden="true" />
            <span className="camara-pista">Acerca la placa hasta que llene el recuadro</span>
          </>
        ) : (
          <div className="camara-apagada">
            <CameraSlash size={28} aria-hidden="true" />
            <span>Cámara apagada</span>
          </div>
        )}
      </div>
      <div className="fila">
        {encendida ? (
          <>
            <button type="button" className="boton boton-primario" onClick={capturar} disabled={deshabilitado}>
              <Aperture size={18} weight="bold" aria-hidden="true" />
              Capturar placa
            </button>
            <button type="button" className="boton" onClick={apagar}>
              Apagar cámara
            </button>
          </>
        ) : (
          <button type="button" className="boton boton-primario" onClick={encender}>
            <Camera size={18} weight="bold" aria-hidden="true" />
            Encender cámara
          </button>
        )}
      </div>
      {error && <p className="aviso aviso-error">{error}</p>}
    </div>
  );
}
