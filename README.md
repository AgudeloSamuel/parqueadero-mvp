# MVP Parqueadero

Sistema de control de ingreso, cobro y salida de vehículos por lectura de placa.
Proyecto de **Ingeniería de Software II**, Universidad Autónoma de Manizales (2026).

**Versión:** 1.0.1

## Equipo

| Integrante | Rol |
|---|---|
| Samuel Agudelo | Product Owner y desarrollo backend |
| Tomás Martínez Jaramillo | Scrum Master y desarrollo frontend |
| Isaac Gracia | Desarrollo backend |

## ¿Qué hace?

- Lee la placa con la cámara del computador (EasyOCR) o con un simulador.
- Clasifica el vehículo: `ABC123` es carro y `ABC12D` es moto.
- Genera un único cobro por placa, sede y día:
  - Carro: $3.850 antes de las 5:30 p. m. y $1.800 desde esa hora.
  - Moto: sin cobro.
- Registra el pago en efectivo sin duplicarlo (idempotente).
- Abre la barrera de salida solo si el cobro está pagado o no existe.
- Envía a validación manual las lecturas con confianza menor a 0,80.
- Controla los cupos por tipo de vehículo (70 por defecto) y muestra **LLENO**.
- Alerta anti-passback: no deja entrar una placa que ya está adentro.
- Permite al administrador configurar tarifas, franja nocturna y cupos, y consultar los ingresos y salidas.
- Horario: el ingreso funciona de 4:00 a. m. a 11:59 p. m.; la salida, las 24 horas.

## Tecnologías

| Componente | Tecnología |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic |
| Base de datos | PostgreSQL 16 |
| Lectura de placas | EasyOCR (CPU) |
| Frontend | React 18, Vite 6, React Router |
| Seguridad | JWT y contraseñas cifradas con bcrypt |
| Pruebas | pytest (backend) y Vitest (frontend) |
| Ejecución | Docker Compose |

## Estructura

```
parqueadero-mvp/
├── backend/
│   ├── app/
│   │   ├── domain/          # Reglas de negocio: vehículo, tarifa, cobro y sus estados, puertos
│   │   ├── application/     # Casos de uso: ingreso, cobro, pago, salida, administración
│   │   ├── infrastructure/  # Repositorios SQL, lectores de placas, seguridad
│   │   └── api/             # Rutas HTTP y control de acceso por rol
│   ├── migrations/          # Migraciones de Alembic (0001 a 0009)
│   └── tests/               # Pruebas por historia de usuario
├── frontend/src/            # Pantallas del operador y del administrador
├── db/                      # Script de arranque de PostgreSQL
├── docs/sprints/            # Registro de los sprints
├── docker-compose.yml
└── .env.example
```

## Requisitos

- **Docker Desktop** abierto (debe decir *Engine running*). Es lo único obligatorio.
- Git, solo para clonar el repositorio.

## Instalación

### 1. Clonar el repositorio
```bash
git clone https://github.com/AgudeloSamuel/parqueadero-mvp.git
cd parqueadero-mvp
```

### 2. Crear el archivo `.env`
```bash
cp .env.example .env
```
En PowerShell: `Copy-Item .env.example .env`

Abre `.env` y completa como mínimo `POSTGRES_PASSWORD` y `JWT_SECRET`. Para generar un `JWT_SECRET` seguro:
```bash
docker run --rm python:3.12-slim python -c "import secrets; print(secrets.token_urlsafe(48))"
```

> El archivo `.env` **nunca se sube al repositorio**. Solo se versiona `.env.example`.

| Variable | Valor por defecto | Descripción |
|---|---|---|
| `POSTGRES_DB` | `parqueadero` | Nombre de la base de datos |
| `POSTGRES_USER` | `parqueadero` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | *(obligatoria)* | Contraseña de PostgreSQL |
| `DATABASE_URL` | *(vacía)* | Opcional, para usar otra base de datos |
| `TZ` | `America/Bogota` | Zona horaria del día de cobro y las franjas |
| `JWT_SECRET` | *(obligatoria)* | Clave para firmar las sesiones (mínimo 32 bytes) |
| `UMBRAL_CONFIANZA` | `0.80` | Confianza mínima de la lectura |
| `LECTOR_PLACAS` | `camara` | `camara` (EasyOCR) o `simulador` |
| `ANTI_PASSBACK` | `activo` | `activo` o `inactivo` |

### 3. Levantar los servicios
```bash
docker compose --profile frontend up --build -d
docker compose ps
```
La primera construcción tarda entre 10 y 20 minutos porque descarga PyTorch para el OCR.

### 4. Crear la base de datos (elige una opción)

**Opción A: migraciones y usuarios propios**
```bash
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.infrastructure.crear_usuario admin ADMIN
docker compose exec backend python -m app.infrastructure.crear_usuario operador OPERADOR
```

**Opción B: script SQL completo** (incluye usuarios de demostración)
```bash
docker compose cp db/parqueadero_mvp.sql db:/tmp/parqueadero_mvp.sql
docker compose exec db psql -U parqueadero -d parqueadero -v ON_ERROR_STOP=1 -f /tmp/parqueadero_mvp.sql
```
Usuarios de demostración: `admin / Admin123` y `operador / Operador123`. Elimínalos en un entorno real.

## Uso

| Dirección | Descripción |
|---|---|
| http://localhost:5173 | Aplicación web |
| http://localhost:8000/docs | Documentación de la API (Swagger) |
| http://localhost:8000/health | Prueba de vida: `{"status":"ok"}` |

- **Operador:** Carril de entrada, Caja, Carril de salida, En el parqueadero y Validación manual.
- **Administrador:** Administración (tarifas, franja nocturna y cupos) y Consultas.

## Pruebas
```bash
docker compose exec backend python -m pytest -v
docker compose exec frontend npm test
```

## Comandos útiles

| Acción | Comando |
|---|---|
| Detener | `docker compose --profile frontend stop` |
| Iniciar de nuevo | `docker compose --profile frontend up -d` |
| Ver logs del backend | `docker compose logs -f backend` |
| Borrar todo, incluidos los datos | `docker compose --profile frontend down -v` |

## Endpoints principales (prefijo `/api/v1`)

| Método | Ruta | Rol |
|---|---|---|
| POST | `/auth/login` | Público |
| POST | `/carril/entrada` y `/carril/entrada/imagen` | Operador |
| GET | `/carril/cupos`, `/carril/adentro`, `/carril/pendientes`, `/carril/movimientos` | Operador |
| POST | `/carril/eventos/{evento_id}/validar` | Operador |
| POST | `/carril/salida` | Operador |
| GET | `/cobros/por-placa/{placa}` | Operador |
| POST | `/cobros/{cobro_id}/pagos` (encabezado `Idempotency-Key`) | Operador |
| GET / PUT | `/admin/tarifas`, `/admin/franjas`, `/admin/cupos` | Administrador |
| GET | `/consultas/eventos` y `/consultas/cobros` | Administrador |

## Flujo de trabajo (Gitflow)

- `main`: solo versiones liberadas (etiqueta `v1.0.0`).
- `develop`: integración de las historias.
- `feature/HUxx-descripcion`: una rama por historia de usuario, creada desde `develop`.
- `release/x.y.z`: preparación de cada versión.
- Todo cambio entra por pull request revisado por otro integrante. Los commits siguen Conventional Commits.

## Gestión

- Tablero Scrum: https://github.com/users/AgudeloSamuel/projects/3
- Sprint 1: 22 al 26 de noviembre de 2026 (HU-01 a HU-06 y HU-13).
- Sprint 2: 27 al 30 de noviembre de 2026 (HU-07 a HU-12).