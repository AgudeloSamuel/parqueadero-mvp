import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Camara, { zonaDeLaGuia } from "./Camara.jsx";

describe("cámara del PC (HU-13)", () => {
  let detener;
  beforeEach(() => {
    detener = vi.fn();
    navigator.mediaDevices = { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: detener }] }) };
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }));
    HTMLCanvasElement.prototype.toBlob = function (listo) {
      listo(new Blob(["foto"], { type: "image/jpeg" }));
    };
  });

  it("enciende la cámara y entrega la foto como placa.jpg", async () => {
    const onCaptura = vi.fn();
    render(<Camara onCaptura={onCaptura} />);
    fireEvent.click(screen.getByRole("button", { name: "Encender cámara" }));
    fireEvent.click(await screen.findByRole("button", { name: "Capturar placa" }));
    expect(onCaptura).toHaveBeenCalledTimes(1);
    const archivo = onCaptura.mock.calls[0][0];
    expect(archivo.name).toBe("placa.jpg");
    expect(archivo.type).toBe("image/jpeg");
  });

  it("al apagarla detiene la cámara", async () => {
    render(<Camara onCaptura={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Encender cámara" }));
    fireEvent.click(await screen.findByRole("button", { name: "Apagar cámara" }));
    expect(detener).toHaveBeenCalled();
    expect(screen.getByText("Cámara apagada")).toBeTruthy();
  });

  it("sin permiso muestra un mensaje claro", async () => {
    navigator.mediaDevices.getUserMedia.mockRejectedValue(Object.assign(new Error(), { name: "NotAllowedError" }));
    render(<Camara onCaptura={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Encender cámara" }));
    await waitFor(() => expect(screen.getByText(/No diste permiso para usar la cámara/)).toBeTruthy());
  });
});

describe("recorte del recuadro guía", () => {
  const rect = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }) });

  it("convierte el recuadro de la pantalla a píxeles del video, con margen", () => {
    // Video 1280x720 mostrado en un marco de 640x360: escala 0,5 y sin recorte.
    const video = { videoWidth: 1280, videoHeight: 720 };
    const zona = zonaDeLaGuia(video, rect(0, 0, 640, 360), rect(120, 100, 400, 200));
    // Margen del 12 %: 48 y 24 px en pantalla, que son 96 y 48 px en el video.
    expect(zona).toEqual({ x: 144, y: 152, ancho: 992, alto: 496 });
  });

  it("si el video está recortado por los lados, lo compensa", () => {
    // Video 4:3 (640x480) en un marco 16:9 de 640x360: escala 1, se esconden 60 px arriba y abajo.
    const video = { videoWidth: 640, videoHeight: 480 };
    const zona = zonaDeLaGuia(video, rect(0, 0, 640, 360), rect(170, 130, 300, 100));
    expect(zona).toEqual({ x: 134, y: 178, ancho: 372, alto: 124 });
  });

  it("sin medidas usa el cuadro completo", () => {
    expect(zonaDeLaGuia({ videoWidth: 640, videoHeight: 480 }, null, null)).toEqual({ x: 0, y: 0, ancho: 640, alto: 480 });
  });
});
