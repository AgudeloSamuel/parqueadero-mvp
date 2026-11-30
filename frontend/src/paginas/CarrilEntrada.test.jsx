import { fireEvent, render, screen } from "@testing-library/react";
import CarrilEntrada from "./CarrilEntrada.jsx";
import { guardarSesion } from "../auth/sesion.js";

const CUPOS = [
  { tipo_vehiculo: "CARRO", capacidad: 70, ocupados: 54, disponibles: 16 },
  { tipo_vehiculo: "MOTO", capacidad: 30, ocupados: 30, disponibles: 0 },
];

const INGRESO_ANTERIOR = {
  evento_id: 40, tipo_evento: "ENTRADA", placa: "QRS456", placa_leida: null, tipo_vehiculo: "CARRO",
  fecha_hora: "2026-11-25T08:15:00-05:00", barrera: "ABIERTA", motivo: "Ingreso registrado",
};

const esConsulta = (url) => /\/carril\/(cupos|movimientos)/.test(String(url));

// Simula el backend: los GET devuelven cupos e historial, y el registro responde `cuerpo`.
function responde(status, cuerpo, historial = [INGRESO_ANTERIOR]) {
  fetch.mockImplementation((url) => {
    if (String(url).includes("/carril/cupos")) {
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(CUPOS) });
    }
    if (String(url).includes("/carril/movimientos")) {
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(historial) });
    }
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(cuerpo) });
  });
}

function llamadaDeRegistro() {
  return fetch.mock.calls.find(([url]) => !esConsulta(url));
}

function registrar(placa) {
  render(<CarrilEntrada />);
  fireEvent.click(screen.getByRole("tab", { name: "Manual" }));
  fireEvent.change(screen.getByLabelText("Placa"), { target: { value: placa } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar ingreso" }));
}

describe("pantalla Carril de entrada", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
  });

  it("envía la lectura y muestra la barrera abierta con el cobro", async () => {
    responde(201, {
      evento_id: 1, placa: "ABC123", confianza: 0.95, sede_id: 1,
      fecha_hora: "2026-11-25T10:45:00-05:00", tipo_vehiculo: "CARRO",
      barrera: "ABIERTA", motivo: "Ingreso registrado", cobro: { id: 7, valor: 3850, estado: "PENDIENTE" },
    });
    registrar("ABC123");
    expect(await screen.findByText("Barrera abierta")).toBeTruthy();
    expect(screen.getByText("$3.850 (pendiente)")).toBeTruthy();
    expect(screen.getByLabelText("Placa ABC123")).toBeTruthy();
    const cuerpo = JSON.parse(llamadaDeRegistro()[1].body);
    expect(cuerpo).toEqual({ placa: "ABC123", confianza: 0.95, sede_id: 1 });
  });

  it("con placa inválida muestra el error del backend", async () => {
    responde(422, { detail: "Formato de placa inválido" });
    registrar("AB-12");
    expect(await screen.findByText("Formato de placa inválido")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("captura con la cámara (HU-13)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
    navigator.mediaDevices = { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) };
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }));
    HTMLCanvasElement.prototype.toBlob = function (listo) {
      listo(new Blob(["foto"], { type: "image/jpeg" }));
    };
  });

  it("envía la foto al backend y muestra el resultado", async () => {
    responde(201, {
      evento_id: 2, placa: "ABC123", confianza: 0.91, sede_id: 1,
      fecha_hora: "2026-11-25T10:50:00-05:00", tipo_vehiculo: "CARRO",
      barrera: "ABIERTA", motivo: "Ingreso registrado",
    });
    render(<CarrilEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Encender cámara" }));
    fireEvent.click(await screen.findByRole("button", { name: "Capturar placa" }));
    expect(await screen.findByText("Barrera abierta")).toBeTruthy();
    const [url, opciones] = llamadaDeRegistro();
    expect(url).toMatch(/\/carril\/entrada\/imagen$/);
    expect(opciones.body.get("imagen").name).toBe("placa.jpg");
    expect(opciones.body.get("sede_id")).toBe("1");
  });

  it("si el OCR no encuentra la placa, pasa a validación manual", async () => {
    responde(201, {
      evento_id: 3, placa: "XYZ98", confianza: 0.42, sede_id: 1,
      fecha_hora: "2026-11-25T10:52:00-05:00", tipo_vehiculo: "NO_RECONOCIDO",
      barrera: "PENDIENTE_VALIDACION", motivo: "Confianza baja: requiere validación manual",
    });
    render(<CarrilEntrada />);
    fireEvent.click(screen.getByRole("button", { name: "Encender cámara" }));
    fireEvent.click(await screen.findByRole("button", { name: "Capturar placa" }));
    expect(await screen.findByText("Pendiente de validación")).toBeTruthy();
  });
});

describe("lectura sin placa", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
  });

  it("si el lector no encuentra placa, lo muestra sin dejar la placa vacía", async () => {
    const sinPlaca = {
      evento_id: 8, placa: null, confianza: 0, sede_id: 1,
      fecha_hora: "2026-11-26T10:00:00-05:00", tipo_vehiculo: null,
      barrera: "PENDIENTE_VALIDACION", motivo: "No se encontró una placa en la imagen",
    };
    responde(201, sinPlaca, [sinPlaca]);
    registrar("ABC123");
    expect(await screen.findByLabelText("Placa sin leer")).toBeTruthy();
    expect(await screen.findByText("Sin leer")).toBeTruthy();
  });
});

describe("últimos ingresos", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
  });

  it("los trae del backend al abrir la pantalla, así no se pierden al cambiar de sección", async () => {
    responde(201, {});
    render(<CarrilEntrada />);
    expect(await screen.findByText("QRS456")).toBeTruthy();
    const url = fetch.mock.calls.map(([u]) => String(u)).find((u) => u.includes("/carril/movimientos"));
    expect(url).toMatch(/sede_id=1&tipo=ENTRADA&limite=10$/);
  });

  it("después de registrar vuelve a pedir la lista", async () => {
    responde(201, {
      evento_id: 41, placa: "ABC123", confianza: 0.95, sede_id: 1,
      fecha_hora: "2026-11-25T10:45:00-05:00", tipo_vehiculo: "CARRO", barrera: "ABIERTA", motivo: "Ingreso registrado",
    });
    registrar("ABC123");
    await screen.findByText("Barrera abierta");
    const pedidos = fetch.mock.calls.filter(([u]) => String(u).includes("/carril/movimientos"));
    expect(pedidos.length).toBe(2);
  });

  it("ya no ofrece leer la placa desde un archivo de foto", () => {
    responde(201, {});
    render(<CarrilEntrada />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Cámara", "Manual"]);
  });
});

describe("cupos en el carril de entrada (HU-08)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    guardarSesion({ token: "jwt", rol: "OPERADOR", usuario: "operador" });
    globalThis.fetch = vi.fn();
    responde(201, {});
  });

  it("muestra los cupos libres por tipo y avisa cuando no hay", async () => {
    render(<CarrilEntrada />);
    expect(await screen.findByText("16 libres")).toBeTruthy();
    expect(screen.getByText("Lleno")).toBeTruthy();
    expect(screen.getByText("Carros · 54 de 70 ocupados")).toBeTruthy();
  });
});
