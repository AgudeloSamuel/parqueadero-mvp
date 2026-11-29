import { fireEvent, render, screen } from "@testing-library/react";
import ValidacionManual from "./ValidacionManual.jsx";
import { guardarSesion } from "../auth/sesion.js";

const PENDIENTE = { evento_id: 12, placa: "XYZ98", confianza: 0.42, sede_id: 1, fecha_hora: "2026-11-27T10:52:00-05:00" };

function backend({ pendientes = [PENDIENTE], validar } = {}) {
  let lista = pendientes;
  fetch.mockImplementation((url, opciones) => {
    if (opciones?.method === "POST") {
      lista = [];
      return Promise.resolve(validar);
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(lista) });
  });
}

describe("pantalla de Validación manual (HU-07)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
  });

  it("confirma la placa corregida y muestra la barrera", async () => {
    backend({
      validar: {
        ok: true, status: 200,
        json: () => Promise.resolve({
          evento_id: 12, placa: "XYZ987", confianza: 0.42, sede_id: 1, fecha_hora: "2026-11-27T10:53:00-05:00",
          tipo_vehiculo: "CARRO", barrera: "ABIERTA", motivo: "Lectura manual validada", lectura_manual: true,
        }),
      },
    });
    render(<ValidacionManual />);
    fireEvent.click(await screen.findByText("XYZ98"));
    fireEvent.change(screen.getByLabelText("Placa correcta"), { target: { value: "XYZ987" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar placa" }));
    expect(await screen.findByText("Barrera abierta")).toBeTruthy();
    const post = fetch.mock.calls.find(([, o]) => o?.method === "POST");
    expect(post[0]).toMatch(/\/carril\/eventos\/12\/validar$/);
    expect(JSON.parse(post[1].body)).toEqual({ placa: "XYZ987" });
    expect(await screen.findByText("Todo al día")).toBeTruthy();
  });

  it("si la placa corregida es inválida muestra el error", async () => {
    backend({ validar: { ok: false, status: 422, json: () => Promise.resolve({ detail: "Formato de placa inválido" }) } });
    render(<ValidacionManual />);
    fireEvent.click(await screen.findByText("XYZ98"));
    fireEvent.change(screen.getByLabelText("Placa correcta"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar placa" }));
    expect(await screen.findByText("Formato de placa inválido")).toBeTruthy();
  });

  it("sin lecturas pendientes muestra que todo está al día", async () => {
    backend({ pendientes: [] });
    render(<ValidacionManual />);
    expect(await screen.findByText("Todo al día")).toBeTruthy();
  });
});
