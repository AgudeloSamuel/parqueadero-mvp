import { fireEvent, render, screen } from "@testing-library/react";
import Consultas from "./Consultas.jsx";
import { guardarSesion } from "../auth/sesion.js";

const EVENTO = {
  id: 5, tipo: "SALIDA", placa: "DEF456", tipo_vehiculo: "CARRO", fecha_hora: "2026-11-27T12:00:00-05:00",
  sede_id: 1, barrera: "CERRADA", motivo: "Pago pendiente: $3850", lectura_manual: false, validada_por: null,
};
const COBRO = {
  id: 2, placa: "ABC123", sede_id: 1, dia_operativo: "2026-11-27", tipo_vehiculo: "CARRO",
  valor: 3850, estado: "PAGADO", creado_en: "2026-11-27T11:00:00-05:00",
};

function pagina(items, extra = {}) {
  return { items, total: items.length, pagina: 1, paginas: 1, tamano: 15, ...extra };
}

function backend(respuesta) {
  fetch.mockImplementation((url) => {
    const datos = typeof respuesta === "function" ? respuesta(String(url)) : respuesta;
    return Promise.resolve({ ok: !datos.detail, status: datos.detail ? 422 : 200, json: () => Promise.resolve(datos) });
  });
}

describe("pantalla de Consultas (HU-11)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "ADMIN", usuario: "admin" });
    globalThis.fetch = vi.fn();
  });

  it("lista los eventos con el motivo legible", async () => {
    backend(pagina([EVENTO]));
    render(<Consultas />);
    expect(await screen.findByText("Pago pendiente: $3.850")).toBeTruthy();
    expect(screen.getByText("1 registro, del más reciente al más antiguo")).toBeTruthy();
  });

  it("envía los filtros al buscar", async () => {
    backend(pagina([EVENTO]));
    render(<Consultas />);
    await screen.findByText("DEF456");
    fireEvent.change(screen.getByLabelText("Placa"), { target: { value: "def456" } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "CERRADA" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await screen.findByText("DEF456");
    const ultima = String(fetch.mock.calls.at(-1)[0]);
    expect(ultima).toContain("/consultas/eventos?");
    expect(ultima).toContain("placa=def456");
    expect(ultima).toContain("estado=CERRADA");
  });

  it("cambia a cobros y pagina los resultados", async () => {
    backend((url) => (url.includes("/cobros") ? pagina([COBRO], { total: 31, paginas: 3 }) : pagina([EVENTO])));
    render(<Consultas />);
    fireEvent.click(screen.getByRole("tab", { name: "Cobros" }));
    expect(await screen.findByRole("cell", { name: "Pagado" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await screen.findByRole("cell", { name: "Pagado" });
    expect(String(fetch.mock.calls.at(-1)[0])).toContain("pagina=2");
  });

  it("muestra el mensaje cuando no hay resultados y los errores de validación", async () => {
    backend(pagina([]));
    render(<Consultas />);
    expect(await screen.findByText("No hay registros para estos filtros.")).toBeTruthy();
    backend({ detail: "La fecha inicial no puede ser mayor que la fecha final" });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-11-28" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-11-27" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(await screen.findByText("La fecha inicial no puede ser mayor que la fecha final")).toBeTruthy();
  });
});
