import { useEffect, useState } from "react";
import { api } from "../api/cliente.js";

const NOMBRES = { CARRO: "Carros", MOTO: "Motos" };

// Anillo que muestra qué parte de la capacidad sigue libre.
export function Anillo({ libres, capacidad }) {
  const radio = 20;
  const perimetro = 2 * Math.PI * radio;
  const proporcion = capacidad > 0 ? libres / capacidad : 0;
  const nivel = libres === 0 ? "lleno" : proporcion <= 0.15 ? "poco" : "bien";
  return (
    <svg className={`anillo anillo-${nivel}`} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r={radio} className="anillo-fondo" />
      <circle
        cx="24"
        cy="24"
        r={radio}
        className="anillo-valor"
        strokeDasharray={perimetro}
        strokeDashoffset={perimetro * (1 - proporcion)}
      />
    </svg>
  );
}

// HU-08: cupos libres por tipo de vehículo. Se recarga cuando cambia `version`.
export default function Cupos({ sedeId, version }) {
  const [cupos, setCupos] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let activo = true;
    api
      .cupos(sedeId)
      .then((datos) => activo && (setCupos(datos), setError("")))
      .catch((e) => activo && setError(e.message));
    return () => {
      activo = false;
    };
  }, [sedeId, version]);

  if (error) return <p className="aviso aviso-error">{error}</p>;
  if (!cupos) return <p className="suave">Cargando cupos...</p>;

  return (
    <ul className="cupos">
      {cupos.map((c) => (
        <li key={c.tipo_vehiculo} className="cupo">
          <Anillo libres={c.disponibles} capacidad={c.capacidad} />
          <span>
            <span className="cupo-numero">{c.disponibles === 0 ? "Lleno" : `${c.disponibles} libres`}</span>
            <span className="cupo-detalle">
              {NOMBRES[c.tipo_vehiculo] ?? c.tipo_vehiculo} · {c.ocupados} de {c.capacidad} ocupados
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
