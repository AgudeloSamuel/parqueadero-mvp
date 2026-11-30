import { Navigate, Route, Routes } from "react-router-dom";
import Administracion from "./paginas/Administracion.jsx";
import Caja from "./paginas/Caja.jsx";
import Consultas from "./paginas/Consultas.jsx";
import CarrilEntrada from "./paginas/CarrilEntrada.jsx";
import CarrilSalida from "./paginas/CarrilSalida.jsx";
import EnParqueadero from "./paginas/EnParqueadero.jsx";
import Login from "./paginas/Login.jsx";
import ValidacionManual from "./paginas/ValidacionManual.jsx";
import Plantilla from "./componentes/Plantilla.jsx";
import RutaProtegida from "./componentes/RutaProtegida.jsx";
import { obtenerSesion } from "./auth/sesion.js";
import { inicioDe } from "./auth/rutas.js";

function Inicio() {
  const sesion = obtenerSesion();
  return <Navigate to={sesion ? inicioDe(sesion.rol) : "/login"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Plantilla />}>
        <Route element={<RutaProtegida rol="OPERADOR" />}>
          <Route path="/entrada" element={<CarrilEntrada />} />
          <Route path="/caja" element={<Caja />} />
          <Route path="/salida" element={<CarrilSalida />} />
          <Route path="/adentro" element={<EnParqueadero />} />
          <Route path="/validacion" element={<ValidacionManual />} />
        </Route>
        <Route element={<RutaProtegida rol="ADMIN" />}>
          <Route path="/consultas" element={<Consultas />} />
          <Route path="/admin" element={<Administracion />} />
        </Route>
      </Route>
      <Route path="*" element={<Inicio />} />
    </Routes>
  );
}
