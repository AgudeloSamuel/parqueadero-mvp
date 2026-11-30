import { fireEvent, render, screen } from "@testing-library/react";
import EnParqueadero, { tiempoAdentro } from "./EnParqueadero.jsx";
import { guardarSesion } from "../auth/sesion.js";

const VEHICULOS = [
  { evento_id: 3, placa: "XYZ12A", tipo_vehiculo: "MOTO", entrada: "2026-11-29T10:30:00-05:00", cobro_valor: 0, cobro_estado: "PAGADO" },
  { evento_id: 2, placa: "DEF456", tipo_vehiculo: "CARRO", entrada: "2026-11-29T09:10:00-05:00", cobro_valor: 3850, cobro_estado: "PAGADO" },
  { evento_id: 1, placa: "ABC123", tipo_vehiculo: "CARRO", entrada: "2026-11-29T08:00:00-05:00", cobro_valor: 3850, cobro_estado: "PENDIENTE" },
];

describe("pantalla En el parqueadero", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(VEHICULOS) });
  });

  it("lista los vehículos que están adentro con el conteo por tipo", async () => {
    render(<EnParqueadero />);
    expect(await screen.findByText("3 vehículos adentro: 2 carros y 1 moto.")).toBeTruthy();
    expect(screen.getByText("ABC123")).toBeTruthy();
    expect(screen.getByText("Debe $3.850")).toBeTruthy();
    expect(screen.getByText("Gratis")).toBeTruthy();
    expect(String(fetch.mock.calls[0][0])).toMatch(/\/carril\/adentro\?sede_id=1$/);
  });

  it("filtra por motos", async () => {
    render(<EnParqueadero />);
    await screen.findByText("ABC123");
    fireEvent.click(screen.getByRole("tab", { name: /Motos/ }));
    expect(screen.getByText("XYZ12A")).toBeTruthy();
    expect(screen.queryByText("ABC123")).toBeNull();
  });

  it("busca por placa aunque se escriba con guion o en minúscula", async () => {
    render(<EnParqueadero />);
    await screen.findByText("ABC123");
    fireEvent.change(screen.getByLabelText("Buscar placa"), { target: { value: "def-4" } });
    expect(screen.getByText("DEF456")).toBeTruthy();
    expect(screen.queryByText("ABC123")).toBeNull();
  });

  it("cuando no hay nadie lo dice", async () => {
    fetch.mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve([]) });
    render(<EnParqueadero />);
    expect(await screen.findByText("No hay vehículos dentro del parqueadero.")).toBeTruthy();
  });
});

describe("tiempo adentro", () => {
  const ahora = new Date("2026-11-29T11:05:00-05:00");
  it.each([
    ["2026-11-29T11:04:40-05:00", "menos de 1 min"],
    ["2026-11-29T10:30:00-05:00", "35 min"],
    ["2026-11-29T09:00:00-05:00", "2 h 05 min"],
  ])("desde %s", (entrada, texto) => {
    expect(tiempoAdentro(entrada, ahora)).toBe(texto);
  });
});
