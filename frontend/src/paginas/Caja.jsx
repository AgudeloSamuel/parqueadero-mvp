import { useState } from "react";
import { CheckCircle, MagnifyingGlass } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { IlustracionVacia } from "../componentes/Ilustraciones.jsx";
import Placa from "../componentes/Placa.jsx";
import { hora, pesos, tipoVehiculo } from "../formato.js";

const SEDE_ID = Number(import.meta.env.VITE_SEDE_ID ?? 1);

const ESTADOS = {
  PENDIENTE: { texto: "Pendiente", clase: "barrera-ambar" },
  PAGADO: { texto: "Pagado", clase: "barrera-verde" },
  VENCIDO: { texto: "Vencido", clase: "barrera-roja" },
  ANULADO: { texto: "Anulado", clase: "barrera-roja" },
};

function nuevaClave() {
  return globalThis.crypto?.randomUUID?.() ?? `caja-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// HU-05: el operador busca el cobro del día por placa y registra el pago en efectivo.
// La clave de idempotencia se crea una vez por cobro: si el botón se presiona dos veces,
// el backend no duplica el pago.
export default function Caja() {
  const [placa, setPlaca] = useState("");
  const [cobro, setCobro] = useState(null);
  const [clave, setClave] = useState("");
  const [recibido, setRecibido] = useState("");
  const [pago, setPago] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function buscar(evento) {
    evento.preventDefault();
    setError("");
    setPago(null);
    setRecibido("");
    setCargando(true);
    try {
      setCobro(await api.buscarCobro(placa, SEDE_ID));
      setClave(nuevaClave());
    } catch (e) {
      setCobro(null);
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }

  async function pagar() {
    setError("");
    setCargando(true);
    try {
      const resultado = await api.pagarCobro(cobro.id, clave);
      setPago(resultado);
      setCobro({ ...cobro, estado: resultado.estado_cobro });
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }

  const monto = Number(recibido || 0);
  const falta = cobro ? Math.max(0, cobro.valor - monto) : 0;
  const cambio = cobro ? Math.max(0, monto - cobro.valor) : 0;
  const puedePagar = cobro?.estado === "PENDIENTE" && falta === 0 && !cargando && !pago;
  const estado = cobro ? ESTADOS[cobro.estado] ?? { texto: cobro.estado, clase: "barrera-roja" } : null;

  return (
    <>
      <header className="encabezado">
        <h1>Caja</h1>
        <p className="suave">Busca el vehículo por su placa y recibe el pago en efectivo.</p>
      </header>
      <div className="columnas">
        <section className="tarjeta">
          <h2>Buscar vehículo</h2>
          <form className="fila" onSubmit={buscar}>
            <label className="campo campo-placa">
              Placa
              <input value={placa} onChange={(e) => setPlaca(e.target.value)} placeholder="ABC123" required />
            </label>
            <button type="submit" className="boton boton-primario" disabled={cargando}>
              <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
              Buscar
            </button>
          </form>
          {error && <p className="aviso aviso-error">{error}</p>}

          {cobro ? (
            <div className="resultado" key={cobro.id}>
              <Placa placa={cobro.placa} />
              <dl className="datos">
                <dt>Vehículo</dt>
                <dd>{tipoVehiculo(cobro.tipo_vehiculo)}</dd>
                <dt>Ingreso</dt>
                <dd>{hora(cobro.creado_en)}</dd>
                <dt>Estado</dt>
                <dd>
                  <span className={`etiqueta ${estado.clase}`}>{estado.texto}</span>
                </dd>
              </dl>
              <div className="total">
                <span className="suave">Total a pagar</span>
                <strong>{pesos(cobro.valor)}</strong>
              </div>
            </div>
          ) : (
            !error && (
              <div className="vacio">
                <IlustracionVacia />
                <p className="suave">Escribe la placa para ver el cobro del día.</p>
              </div>
            )
          )}
        </section>

        <section className="tarjeta" aria-live="polite">
          <h2>Pago en efectivo</h2>
          {!cobro && <p className="suave">Primero busca un vehículo.</p>}
          {cobro && cobro.estado !== "PENDIENTE" && !pago && (
            <p className="aviso aviso-info">Este cobro no tiene pagos pendientes.</p>
          )}
          {cobro && (cobro.estado === "PENDIENTE" || pago) && (
            <div className="pila">
              <label className="campo">
                Valor recibido
                <input
                  type="number"
                  min="0"
                  step="50"
                  inputMode="numeric"
                  value={recibido}
                  onChange={(e) => setRecibido(e.target.value)}
                  placeholder={String(cobro.valor)}
                  disabled={Boolean(pago)}
                />
              </label>
              <div className={`total ${falta > 0 ? "total-falta" : "total-cambio"}`}>
                <span className="suave">{falta > 0 ? "Falta" : "Cambio a entregar"}</span>
                <strong>{pesos(falta > 0 ? falta : cambio)}</strong>
              </div>
              {pago ? (
                <p className="aviso aviso-exito" role="status">
                  <CheckCircle size={18} weight="fill" aria-hidden="true" />
                  Pago registrado. El vehículo puede salir y volver a entrar sin pagar hasta las {hora(pago.pase_hasta)}.
                </p>
              ) : (
                <button type="button" className="boton boton-primario boton-ancho" onClick={pagar} disabled={!puedePagar}>
                  Registrar pago
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
