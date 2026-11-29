import { Navigate, Route, Routes } from "react-router-dom";
import Caja from "./paginas/Caja.jsx";
import CarrilEntrada from "./paginas/CarrilEntrada.jsx";
import CarrilSalida from "./paginas/CarrilSalida.jsx";
import Login from "./paginas/Login.jsx";
import ValidacionManual from "./paginas/ValidacionManual.jsx";
import Pendiente from "./paginas/Pendiente.jsx";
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
          <Route path="/validacion" element={<ValidacionManual />} />
        </Route>
        <Route element={<RutaProtegida rol="ADMIN" />}>
          <Route path="/consultas" element={<Pendiente titulo="Consultas" historia="la HU-11" />} />
          <Route path="/admin" element={<Pendiente titulo="Administración" historia="la configuración (HU-09 y HU-10)" />} />
        </Route>
      </Route>
      <Route path="*" element={<Inicio />} />
    </Routes>
  );
}
