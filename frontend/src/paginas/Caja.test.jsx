import { fireEvent, render, screen } from "@testing-library/react";
import Caja from "./Caja.jsx";
import { guardarSesion } from "../auth/sesion.js";

const COBRO = {
  id: 7, placa: "ABC123", sede_id: 1, dia_operativo: "2026-11-27", tipo_vehiculo: "CARRO",
  valor: 3850, estado: "PENDIENTE", creado_en: "2026-11-27T06:30:00-05:00",
};

function backend({ cobro = COBRO, status = 200 } = {}) {
  fetch.mockImplementation((url, opciones) => {
    if (opciones?.method === "POST") {
      return Promise.resolve({
        ok: true, status: 201,
        json: () => Promise.resolve({ pago_id: 1, cobro_id: 7, valor: 3850, estado_cobro: "PAGADO", pase_hasta: "2026-11-27T23:59:00-05:00" }),
      });
    }
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(cobro) });
  });
}

async function buscar(placa = "ABC123") {
  render(<Caja />);
  fireEvent.change(screen.getByLabelText("Placa"), { target: { value: placa } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
}

describe("pantalla de Caja (HU-05)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
  });

  it("busca el cobro por placa y muestra el total", async () => {
    backend();
    await buscar();
    expect(await screen.findByText("Pendiente")).toBeTruthy();
    expect(screen.getAllByText("$3.850").length).toBeGreaterThan(0);
    expect(fetch.mock.calls[0][0]).toMatch(/\/cobros\/por-placa\/ABC123\?sede_id=1$/);
  });

  it("no deja pagar si el valor recibido no alcanza y calcula el cambio", async () => {
    backend();
    await buscar();
    await screen.findByText("Pendiente");
    const pagar = screen.getByRole("button", { name: "Registrar pago" });
    fireEvent.change(screen.getByLabelText("Valor recibido"), { target: { value: "2000" } });
    expect(screen.getByText("Falta")).toBeTruthy();
    expect(pagar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Valor recibido"), { target: { value: "10000" } });
    expect(screen.getByText("$6.150")).toBeTruthy();
    expect(pagar.disabled).toBe(false);
  });

  it("registra el pago con clave de idempotencia", async () => {
    backend();
    await buscar();
    await screen.findByText("Pendiente");
    fireEvent.change(screen.getByLabelText("Valor recibido"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));
    expect(await screen.findByText(/Pago registrado/)).toBeTruthy();
    const [url, opciones] = fetch.mock.calls[1];
    expect(url).toMatch(/\/cobros\/7\/pagos$/);
    expect(opciones.headers["Idempotency-Key"]).toBeTruthy();
    expect(screen.getByText("Pagado")).toBeTruthy();
  });

  it("si la placa no tiene cobro muestra el mensaje del backend", async () => {
    backend({ status: 404, cobro: { detail: "No hay un cobro del día para la placa XYZ987" } });
    await buscar("XYZ987");
    expect(await screen.findByText("No hay un cobro del día para la placa XYZ987")).toBeTruthy();
  });
});
