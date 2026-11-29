import { useCallback, useEffect, useState } from "react";
import { CaretLeft, CaretRight, MagnifyingGlass, ListChecks, Receipt } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { EstadoBarrera } from "../componentes/Barrera.jsx";
import { IlustracionVacia } from "../componentes/Ilustraciones.jsx";
import { hora, motivoLegible, pesos, tipoVehiculo } from "../formato.js";

const VISTAS = [
  { id: "eventos", nombre: "Ingresos y salidas", Icono: ListChecks },
  { id: "cobros", nombre: "Cobros", Icono: Receipt },
];

const ESTADOS = {
  eventos: [
    ["", "Todas las barreras"],
    ["ABIERTA", "Abierta"],
    ["CERRADA", "Cerrada"],
    ["LLENO", "Lleno"],
    ["PENDIENTE_VALIDACION", "Pendiente"],
  ],
  cobros: [
    ["", "Todos los estados"],
    ["PENDIENTE", "Pendiente"],
    ["PAGADO", "Pagado"],
    ["VENCIDO", "Vencido"],
    ["ANULADO", "Anulado"],
  ],
};

const ESTILO_COBRO = { PENDIENTE: "barrera-ambar", PAGADO: "barrera-verde", VENCIDO: "barrera-roja", ANULADO: "barrera-roja" };
const VACIO = { placa: "", desde: "", hasta: "", estado: "" };

function fecha(iso) {
  return new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });
}

function fechaDia(texto) {
  const [a, m, d] = texto.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}

// HU-11: el administrador revisa la operación con filtros y paginación.
export default function Consultas() {
  const [vista, setVista] = useState("eventos");
  const [filtros, setFiltros] = useState(VACIO);
  const [aplicados, setAplicados] = useState(VACIO);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setError("");
    try {
      setDatos(await api.consultar(vista, { ...aplicados, pagina, tamano: 15 }));
    } catch (e) {
      setDatos(null);
      setError(e.message);
    }
  }, [vista, aplicados, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function cambiarVista(id) {
    setVista(id);
    setFiltros({ ...filtros, estado: "" });
    setAplicados({ ...aplicados, estado: "" });
    setPagina(1);
  }

  function buscar(evento) {
    evento.preventDefault();
    setAplicados(filtros);
    setPagina(1);
  }

  function campo(nombre) {
    return { value: filtros[nombre], onChange: (e) => setFiltros({ ...filtros, [nombre]: e.target.value }) };
  }

  const indice = VISTAS.findIndex((v) => v.id === vista);

  return (
    <>
      <header className="encabezado">
        <h1>Consultas</h1>
        <p className="suave">Revisa los ingresos, las salidas y los cobros del parqueadero.</p>
      </header>

      <section className="tarjeta">
        <div className="tarjeta-cabeza">
          <h2>Filtros</h2>
          <div className="segmentos" role="tablist" aria-label="Qué consultar" style={{ "--indice": indice, "--opciones": VISTAS.length }}>
            <span className="segmentos-indicador" aria-hidden="true" />
            {VISTAS.map(({ id, nombre, Icono }) => (
              <button key={id} type="button" role="tab" aria-selected={vista === id} className="segmento" onClick={() => cambiarVista(id)}>
                <Icono size={16} weight="bold" aria-hidden="true" />
                {nombre}
              </button>
            ))}
          </div>
        </div>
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
            Estado
            <select {...campo("estado")}>
              {ESTADOS[vista].map(([valor, texto]) => (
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
          <h2>Resultados</h2>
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
            {vista === "eventos" ? (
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
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Día</th>
                    <th>Placa</th>
                    <th>Vehículo</th>
                    <th>Valor</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.items.map((c) => (
                    <tr key={c.id}>
                      <td className="numero">{fechaDia(c.dia_operativo)}</td>
                      <td className="celda-placa">{c.placa}</td>
                      <td>{tipoVehiculo(c.tipo_vehiculo)}</td>
                      <td className="numero">{pesos(c.valor)}</td>
                      <td>
                        <span className={`etiqueta ${ESTILO_COBRO[c.estado] ?? "barrera-roja"}`}>{c.estado.charAt(0) + c.estado.slice(1).toLowerCase()}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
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
