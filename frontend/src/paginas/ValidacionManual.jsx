import { useCallback, useEffect, useState } from "react";
import { ArrowClockwise, CheckCircle } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { IlustracionVacia } from "../componentes/Ilustraciones.jsx";
import { Resultado } from "../componentes/Resultado.jsx";
import { hora } from "../formato.js";

const SEDE_ID = Number(import.meta.env.VITE_SEDE_ID ?? 1);

function porcentaje(confianza) {
  return `${Math.round(confianza * 100)} %`;
}

// HU-07: el operador revisa las lecturas con confianza baja y confirma o corrige la placa.
export default function ValidacionManual() {
  const [pendientes, setPendientes] = useState(null);
  const [elegida, setElegida] = useState(null);
  const [placa, setPlaca] = useState("");
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setPendientes(await api.pendientes(SEDE_ID));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function elegir(lectura) {
    setElegida(lectura);
    setPlaca(lectura.placa ?? "");
    setResultado(null);
    setError("");
  }

  async function confirmar(evento) {
    evento.preventDefault();
    setError("");
    setCargando(true);
    try {
      const datos = await api.validarLectura(elegida.evento_id, placa);
      setResultado(datos);
      setElegida(null);
      setPlaca("");
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <header className="encabezado">
        <h1>Validación manual</h1>
        <p className="suave">Revisa las lecturas con confianza baja y confirma la placa correcta.</p>
      </header>
      <div className="columnas">
        <section className="tarjeta">
          <div className="tarjeta-cabeza">
            <h2>Lecturas pendientes</h2>
            <button type="button" className="boton" onClick={cargar}>
              <ArrowClockwise size={16} weight="bold" aria-hidden="true" />
              Actualizar
            </button>
          </div>
          {pendientes === null && !error && <p className="suave">Cargando lecturas...</p>}
          {pendientes?.length === 0 && (
            <div className="vacio">
              <IlustracionVacia />
              <p className="vacio-titulo">Todo al día</p>
              <p className="suave">No hay lecturas esperando validación.</p>
            </div>
          )}
          {pendientes?.length > 0 && (
            <ul className="lista-pendientes">
              {pendientes.map((l) => (
                <li key={l.evento_id}>
                  <button
                    type="button"
                    className="pendiente"
                    aria-pressed={elegida?.evento_id === l.evento_id}
                    onClick={() => elegir(l)}
                  >
                    <span className="celda-placa">{l.placa ?? "Sin leer"}</span>
                    <span className="suave">{hora(l.fecha_hora)}</span>
                    <span className="etiqueta barrera-ambar">Confianza {porcentaje(l.confianza)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tarjeta" aria-live="polite">
          <h2>Confirmar placa</h2>
          {elegida ? (
            <form className="pila" onSubmit={confirmar}>
              <p className="suave">
                El lector leyó <strong>{elegida.placa ?? "nada"}</strong> con una confianza de {porcentaje(elegida.confianza)}.
                Verifica la placa del vehículo y corrígela si hace falta.
              </p>
              <label className="campo campo-placa">
                Placa correcta
                <input value={placa} onChange={(e) => setPlaca(e.target.value)} placeholder="ABC123" required autoFocus />
              </label>
              <div className="fila">
                <button type="submit" className="boton boton-primario" disabled={cargando}>
                  <CheckCircle size={18} weight="bold" aria-hidden="true" />
                  Confirmar placa
                </button>
                <button type="button" className="boton" onClick={() => setElegida(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : resultado ? (
            <Resultado resultado={resultado} />
          ) : (
            <p className="suave">Elige una lectura de la lista.</p>
          )}
          {error && <p className="aviso aviso-error">{error}</p>}
        </section>
      </div>
    </>
  );
}
