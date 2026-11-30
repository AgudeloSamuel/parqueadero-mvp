import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowClockwise, MagnifyingGlass } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { IlustracionVacia } from "../componentes/Ilustraciones.jsx";
import { hora, pesos, tipoVehiculo } from "../formato.js";

const SEDE_ID = Number(import.meta.env.VITE_SEDE_ID ?? 1);
const CADA_MEDIO_MINUTO = 30_000;

const FILTROS = [
  { id: "TODOS", nombre: "Todos" },
  { id: "CARRO", nombre: "Carros" },
  { id: "MOTO", nombre: "Motos" },
];

// "2 h 05 min", "35 min" o "menos de 1 min".
export function tiempoAdentro(entradaIso, ahora = new Date()) {
  const minutos = Math.max(0, Math.floor((ahora - new Date(entradaIso)) / 60_000));
  if (minutos < 1) return "menos de 1 min";
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas ? `${horas} h ${String(resto).padStart(2, "0")} min` : `${resto} min`;
}

function Cobro({ valor, estado }) {
  if (estado == null) return <span className="suave">Sin cobro</span>;
  if (valor === 0) return <span className="etiqueta barrera-verde">Gratis</span>;
  if (estado === "PAGADO") return <span className="etiqueta barrera-verde">Pagado</span>;
  return <span className="etiqueta barrera-ambar">Debe {pesos(valor)}</span>;
}

// Muestra los carros y motos que están dentro del parqueadero en este momento.
// Usa la misma regla que los cupos, así que el conteo siempre coincide.
export default function EnParqueadero() {
  const [vehiculos, setVehiculos] = useState(null);
  const [filtro, setFiltro] = useState("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState("");
  const [ahora, setAhora] = useState(() => new Date());

  const cargar = useCallback(async () => {
    try {
      setVehiculos(await api.adentro(SEDE_ID));
      setAhora(new Date());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargar();
    const reloj = setInterval(cargar, CADA_MEDIO_MINUTO);
    return () => clearInterval(reloj);
  }, [cargar]);

  const conteo = useMemo(() => {
    const lista = vehiculos ?? [];
    return {
      TODOS: lista.length,
      CARRO: lista.filter((v) => v.tipo_vehiculo === "CARRO").length,
      MOTO: lista.filter((v) => v.tipo_vehiculo === "MOTO").length,
    };
  }, [vehiculos]);

  const texto = busqueda.trim().toUpperCase().replace(/[\s-]/g, "");
  const visibles = (vehiculos ?? []).filter(
    (v) => (filtro === "TODOS" || v.tipo_vehiculo === filtro) && v.placa.includes(texto),
  );
  const indice = FILTROS.findIndex((f) => f.id === filtro);

  return (
    <>
      <header className="encabezado">
        <h1>En el parqueadero</h1>
        <p className="suave">
          {vehiculos === null
            ? "Consultando los vehículos..."
            : `${conteo.TODOS} ${conteo.TODOS === 1 ? "vehículo adentro" : "vehículos adentro"}: ${conteo.CARRO} ${conteo.CARRO === 1 ? "carro" : "carros"} y ${conteo.MOTO} ${conteo.MOTO === 1 ? "moto" : "motos"}.`}
        </p>
      </header>

      <section className="tarjeta">
        <div className="tarjeta-cabeza">
          <div className="segmentos" role="tablist" aria-label="Tipo de vehículo" style={{ "--indice": indice, "--opciones": FILTROS.length }}>
            <span className="segmentos-indicador" aria-hidden="true" />
            {FILTROS.map(({ id, nombre }) => (
              <button key={id} type="button" role="tab" aria-selected={filtro === id} className="segmento" onClick={() => setFiltro(id)}>
                {nombre} <span className="segmento-conteo">{conteo[id]}</span>
              </button>
            ))}
          </div>
          <div className="fila">
            <label className="campo-busqueda">
              <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar placa"
                aria-label="Buscar placa"
              />
            </label>
            <button type="button" className="boton" onClick={cargar}>
              <ArrowClockwise size={16} weight="bold" aria-hidden="true" />
              Actualizar
            </button>
          </div>
        </div>

        {error && <p className="aviso aviso-error">{error}</p>}
        {vehiculos === null && !error && <p className="suave">Cargando...</p>}

        {vehiculos !== null && visibles.length === 0 && (
          <div className="vacio">
            <IlustracionVacia />
            <p className="suave">
              {vehiculos.length === 0
                ? "No hay vehículos dentro del parqueadero."
                : "Ningún vehículo coincide con la búsqueda."}
            </p>
          </div>
        )}

        {visibles.length > 0 && (
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr>
                  <th>Placa</th>
                  <th>Vehículo</th>
                  <th>Entró</th>
                  <th>Tiempo adentro</th>
                  <th>Cobro del día</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((v) => (
                  <tr key={v.placa}>
                    <td className="celda-placa">{v.placa}</td>
                    <td>{tipoVehiculo(v.tipo_vehiculo)}</td>
                    <td className="numero">{hora(v.entrada)}</td>
                    <td className="numero">{tiempoAdentro(v.entrada, ahora)}</td>
                    <td>
                      <Cobro valor={v.cobro_valor} estado={v.cobro_estado} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
