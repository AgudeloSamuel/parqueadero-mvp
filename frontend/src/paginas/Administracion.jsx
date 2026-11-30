import { useEffect, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { api } from "../api/cliente.js";
import { Anillo } from "../componentes/Cupos.jsx";
import { horaDelDia } from "../formato.js";

const SEDE_ID = Number(import.meta.env.VITE_SEDE_ID ?? 1);
const NOMBRES = { CARRO: "Carro", MOTO: "Moto" };

// Mensaje de resultado por sección: guardado o error del backend.
function Aviso({ estado }) {
  if (!estado) return null;
  if (estado.error) return <p className="aviso aviso-error">{estado.error}</p>;
  return (
    <p className="aviso aviso-exito" role="status">
      <CheckCircle size={18} weight="fill" aria-hidden="true" />
      {estado.ok}
    </p>
  );
}

// HU-09: tarifas por tipo y franja. RN-02 la valida el backend.
function Tarifas() {
  const [valores, setValores] = useState(null);
  const [estado, setEstado] = useState(null);

  useEffect(() => {
    api
      .tarifas()
      .then((lista) => {
        const porTipo = {};
        for (const t of lista) porTipo[t.tipo_vehiculo] = { ...porTipo[t.tipo_vehiculo], [t.franja]: String(t.valor) };
        setValores(porTipo);
      })
      .catch((e) => setEstado({ error: e.message }));
  }, []);

  function cambiar(tipo, franja, valor) {
    setValores({ ...valores, [tipo]: { ...valores[tipo], [franja]: valor } });
  }

  async function guardar(tipo) {
    setEstado(null);
    try {
      await api.cambiarTarifas(tipo, Number(valores[tipo].DIURNA), Number(valores[tipo].NOCTURNA));
      setEstado({ ok: `Tarifas de ${NOMBRES[tipo]?.toLowerCase() ?? tipo} guardadas.` });
    } catch (e) {
      setEstado({ error: e.message });
    }
  }

  return (
    <section className="tarjeta">
      <h2>Tarifas</h2>
      <p className="suave">Cobro único por día, según la hora en que entra el vehículo.</p>
      {!valores && !estado && <p className="suave">Cargando tarifas...</p>}
      {valores &&
        Object.keys(valores).map((tipo) => (
          <div key={tipo} className="fila fila-tarifa">
            <span className="fila-titulo">{NOMBRES[tipo] ?? tipo}</span>
            <label className="campo">
              Diurna
              <input type="number" min="0" step="50" value={valores[tipo].DIURNA} onChange={(e) => cambiar(tipo, "DIURNA", e.target.value)} aria-label={`Tarifa diurna de ${NOMBRES[tipo]}`} />
            </label>
            <label className="campo">
              Nocturna
              <input type="number" min="0" step="50" value={valores[tipo].NOCTURNA} onChange={(e) => cambiar(tipo, "NOCTURNA", e.target.value)} aria-label={`Tarifa nocturna de ${NOMBRES[tipo]}`} />
            </label>
            <button type="button" className="boton" onClick={() => guardar(tipo)}>
              Guardar
            </button>
          </div>
        ))}
      <p className="suave nota">La tarifa nocturna debe ser menor que la diurna.</p>
      <Aviso estado={estado} />
    </section>
  );
}

// HU-09: hora en que empieza la tarifa nocturna.
function Franjas() {
  const [franjas, setFranjas] = useState(null);
  const [inicio, setInicio] = useState("");
  const [estado, setEstado] = useState(null);

  useEffect(() => {
    api
      .franjas()
      .then((f) => {
        setFranjas(f);
        setInicio(f.nocturna_desde.slice(0, 5));
      })
      .catch((e) => setEstado({ error: e.message }));
  }, []);

  async function guardar(evento) {
    evento.preventDefault();
    setEstado(null);
    try {
      const f = await api.cambiarInicioNocturna(inicio);
      setFranjas(f);
      setEstado({ ok: "Horario guardado." });
    } catch (e) {
      setEstado({ error: e.message });
    }
  }

  return (
    <section className="tarjeta">
      <h2>Horario y franjas</h2>
      {franjas && (
        <dl className="datos">
          <dt>Ingreso de vehículos</dt>
          <dd>
            {horaDelDia(franjas.diurna_desde)} a {horaDelDia(franjas.nocturna_hasta)}
          </dd>
          <dt>Franja diurna</dt>
          <dd>
            {horaDelDia(franjas.diurna_desde)} a {horaDelDia(franjas.diurna_hasta)}
          </dd>
          <dt>Franja nocturna</dt>
          <dd>
            {horaDelDia(franjas.nocturna_desde)} a {horaDelDia(franjas.nocturna_hasta)}
          </dd>
          <dt>Salida</dt>
          <dd>24 horas</dd>
        </dl>
      )}
      <form className="fila" onSubmit={guardar}>
        <label className="campo campo-corto">
          Inicio de la tarifa nocturna
          <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
        </label>
        <button type="submit" className="boton">
          Guardar horario
        </button>
      </form>
      <Aviso estado={estado} />
    </section>
  );
}

// HU-10: capacidad por tipo de vehículo.
function CuposAdmin() {
  const [cupos, setCupos] = useState(null);
  const [valores, setValores] = useState({});
  const [estado, setEstado] = useState(null);

  function mostrar(lista) {
    setCupos(lista);
    setValores(Object.fromEntries(lista.map((c) => [c.tipo_vehiculo, String(c.capacidad)])));
  }

  useEffect(() => {
    api
      .cuposAdmin(SEDE_ID)
      .then(mostrar)
      .catch((e) => setEstado({ error: e.message }));
  }, []);

  async function guardar(tipo) {
    setEstado(null);
    try {
      mostrar(await api.cambiarCupo(tipo, Number(valores[tipo]), SEDE_ID));
      setEstado({ ok: `Cupo de ${NOMBRES[tipo]?.toLowerCase() ?? tipo}s guardado.` });
    } catch (e) {
      setEstado({ error: e.message });
    }
  }

  return (
    <section className="tarjeta">
      <h2>Cupos del parqueadero</h2>
      <p className="suave">No pueden ser negativos ni menores que los vehículos que están adentro.</p>
      {!cupos && !estado && <p className="suave">Cargando cupos...</p>}
      {cupos && (
        <div className="cupos-admin">
          {cupos.map((c) => (
            <div key={c.tipo_vehiculo} className="cupo-admin">
              <Anillo libres={c.disponibles} capacidad={c.capacidad} />
              <div className="pila">
                <span>
                  <strong>{NOMBRES[c.tipo_vehiculo] ?? c.tipo_vehiculo}s</strong>
                  <span className="suave"> · {c.ocupados} adentro ahora</span>
                </span>
                <div className="fila">
                  <label className="campo campo-corto">
                    Capacidad
                    <input type="number" min="0" value={valores[c.tipo_vehiculo] ?? ""} onChange={(e) => setValores({ ...valores, [c.tipo_vehiculo]: e.target.value })} aria-label={`Capacidad de ${NOMBRES[c.tipo_vehiculo]}s`} />
                  </label>
                  <button type="button" className="boton" onClick={() => guardar(c.tipo_vehiculo)}>
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Aviso estado={estado} />
    </section>
  );
}

export default function Administracion() {
  return (
    <>
      <header className="encabezado">
        <h1>Administración</h1>
        <p className="suave">Ajusta las tarifas, el horario y los cupos. Los cambios no alteran los cobros ya generados.</p>
      </header>
      <div className="columnas columnas-iguales">
        <Tarifas />
        <Franjas />
      </div>
      <CuposAdmin />
    </>
  );
}
