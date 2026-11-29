import { fireEvent, render, screen, within } from "@testing-library/react";
import Administracion from "./Administracion.jsx";
import { guardarSesion } from "../auth/sesion.js";

const TARIFAS = [
  { id: 1, tipo_vehiculo: "CARRO", franja: "DIURNA", valor: 3850 },
  { id: 2, tipo_vehiculo: "CARRO", franja: "NOCTURNA", valor: 1800 },
  { id: 3, tipo_vehiculo: "MOTO", franja: "DIURNA", valor: 0 },
  { id: 4, tipo_vehiculo: "MOTO", franja: "NOCTURNA", valor: 0 },
];
const FRANJAS = { diurna_desde: "04:00:00", diurna_hasta: "17:29:00", nocturna_desde: "17:30:00", nocturna_hasta: "23:59:00" };
const CUPOS = [
  { tipo_vehiculo: "CARRO", capacidad: 70, ocupados: 12, disponibles: 58 },
  { tipo_vehiculo: "MOTO", capacidad: 20, ocupados: 5, disponibles: 15 },
];

function ok(datos) {
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(datos) });
}

function backend(respuestasPut = {}) {
  fetch.mockImplementation((url, opciones) => {
    const ruta = String(url);
    if (opciones?.method === "PUT") {
      for (const [patron, respuesta] of Object.entries(respuestasPut)) if (ruta.includes(patron)) return respuesta;
      return ok([]);
    }
    if (ruta.includes("/admin/tarifas")) return ok(TARIFAS);
    if (ruta.includes("/admin/franjas")) return ok(FRANJAS);
    return ok(CUPOS);
  });
}

describe("pantalla de Administración (HU-09 y HU-10)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "ADMIN", usuario: "admin" });
    globalThis.fetch = vi.fn();
  });

  it("muestra tarifas, horario y cupos actuales", async () => {
    backend();
    render(<Administracion />);
    expect((await screen.findByLabelText("Tarifa diurna de Carro")).value).toBe("3850");
    expect(screen.getByLabelText("Tarifa nocturna de Carro").value).toBe("1800");
    expect(await screen.findByText("24 horas")).toBeTruthy();
    expect((await screen.findByLabelText("Capacidad de Motos")).value).toBe("20");
  });

  it("guarda un cupo nuevo de motos (HU-10)", async () => {
    backend({ "/admin/cupos/MOTO": ok([CUPOS[0], { ...CUPOS[1], capacidad: 30, disponibles: 25 }]) });
    render(<Administracion />);
    const campo = await screen.findByLabelText("Capacidad de Motos");
    fireEvent.change(campo, { target: { value: "30" } });
    const tarjeta = campo.closest(".cupo-admin");
    fireEvent.click(within(tarjeta).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Cupo de motos guardado.")).toBeTruthy();
    const put = fetch.mock.calls.find(([, o]) => o?.method === "PUT");
    expect(put[0]).toMatch(/\/admin\/cupos\/MOTO\?sede_id=1$/);
    expect(JSON.parse(put[1].body)).toEqual({ capacidad: 30 });
  });

  it("muestra el error del backend si el cupo es menor que la ocupación", async () => {
    backend({
      "/admin/cupos/CARRO": Promise.resolve({
        ok: false, status: 422,
        json: () => Promise.resolve({ detail: "El cupo no puede ser menor que la ocupación actual (12 vehículos adentro)" }),
      }),
    });
    render(<Administracion />);
    const campo = await screen.findByLabelText("Capacidad de Carros");
    fireEvent.change(campo, { target: { value: "5" } });
    fireEvent.click(within(campo.closest(".cupo-admin")).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText(/menor que la ocupación actual/)).toBeTruthy();
  });

  it("muestra el rechazo de RN-02 al guardar tarifas", async () => {
    backend({
      "/admin/tarifas/CARRO": Promise.resolve({
        ok: false, status: 422, json: () => Promise.resolve({ detail: "La tarifa nocturna debe ser menor que la diurna" }),
      }),
    });
    render(<Administracion />);
    const nocturna = await screen.findByLabelText("Tarifa nocturna de Carro");
    fireEvent.change(nocturna, { target: { value: "5000" } });
    fireEvent.click(within(nocturna.closest(".fila-tarifa")).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("La tarifa nocturna debe ser menor que la diurna")).toBeTruthy();
  });
});
