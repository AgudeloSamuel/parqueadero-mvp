import { useCallback, useEffect, useState } from "react";
import { CaretLeft, CaretRight, MagnifyingGlass } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { EstadoBarrera } from "../componentes/Barrera.jsx";
import { IlustracionVacia } from "../componentes/Ilustraciones.jsx";
import { hora, motivoLegible, tipoVehiculo } from "../formato.js";

const BARRERAS = [
  ["", "Todas las barreras"],
  ["ABIERTA", "Abierta"],
  ["CERRADA", "Cerrada"],
  ["LLENO", "Lleno"],
  ["PENDIENTE_VALIDACION", "Pendiente"],
];

const VACIO = { placa: "", desde: "", hasta: "", estado: "" };

function fecha(iso) {
  return new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });
}

// HU-11: el administrador revisa los ingresos y salidas con filtros y paginación.
export default function Consultas() {
  const [filtros, setFiltros] = useState(VACIO);
  const [aplicados, setAplicados] = useState(VACIO);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setError("");
    try {
      setDatos(await api.consultar("eventos", { ...aplicados, pagina, tamano: 15 }));
    } catch (e) {
      setDatos(null);
      setError(e.message);
    }
  }, [aplicados, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function buscar(evento) {
    evento.preventDefault();
    setAplicados(filtros);
    setPagina(1);
  }

  function campo(nombre) {
    return { value: filtros[nombre], onChange: (e) => setFiltros({ ...filtros, [nombre]: e.target.value }) };
  }

  return (
    <>
      <header className="encabezado">
        <h1>Consultas</h1>
        <p className="suave">Revisa los ingresos y las salidas del parqueadero.</p>
      </header>

      <section className="tarjeta">
        <h2>Filtros</h2>
        <form className="filtros" onSubmit={buscar}>
          <label className="campo">
            Placa
            <input {...campo("placa")} placeholder="Todas" />
          </label>
          <label className="campo">
            Desde
            <input type="date" {...campo("desde")} />
          </label>
          <label className="campo">
            Hasta
            <input type="date" {...campo("hasta")} />
          </label>
          <label className="campo">
            Barrera
            <select {...campo("estado")}>
              {BARRERAS.map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="boton boton-primario">
            <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
            Buscar
          </button>
        </form>
      </section>

      <section className="tarjeta" aria-live="polite">
        <div className="tarjeta-cabeza">
          <h2>Ingresos y salidas</h2>
          {datos && <span className="suave">{datos.total === 1 ? "1 registro" : `${datos.total} registros`}, del más reciente al más antiguo</span>}
        </div>
        {error && <p className="aviso aviso-error">{error}</p>}
        {!datos && !error && <p className="suave">Cargando...</p>}
        {datos?.items.length === 0 && (
          <div className="vacio">
            <IlustracionVacia />
            <p className="suave">No hay registros para estos filtros.</p>
          </div>
        )}
        {datos?.items.length > 0 && (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Movimiento</th>
                  <th>Placa</th>
                  <th>Vehículo</th>
                  <th>Barrera</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {datos.items.map((e) => (
                  <tr key={e.id}>
                    <td className="numero">
                      {fecha(e.fecha_hora)} · {hora(e.fecha_hora)}
                    </td>
                    <td>{e.tipo === "ENTRADA" ? "Ingreso" : "Salida"}</td>
                    <td className="celda-placa">
                      {e.placa ?? "Sin leer"}
                      {e.lectura_manual && <span className="suave"> (manual)</span>}
                    </td>
                    <td>{tipoVehiculo(e.tipo_vehiculo)}</td>
                    <td>
                      <EstadoBarrera estado={e.barrera} />
                    </td>
                    <td>{motivoLegible(e.motivo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {datos && datos.paginas > 1 && (
          <nav className="paginacion" aria-label="Paginación">
            <button type="button" className="boton" onClick={() => setPagina(pagina - 1)} disabled={pagina <= 1}>
              <CaretLeft size={16} weight="bold" aria-hidden="true" />
              Anterior
            </button>
            <span className="suave">
              Página {datos.pagina} de {datos.paginas}
            </span>
            <button type="button" className="boton" onClick={() => setPagina(pagina + 1)} disabled={pagina >= datos.paginas}>
              Siguiente
              <CaretRight size={16} weight="bold" aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    </>
  );
}
