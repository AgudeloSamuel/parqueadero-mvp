from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import accesos, admin_cupos, admin_tarifas, auth, carril, cobros, consultas

app = FastAPI(title="MVP Parqueadero", version="1.0.1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)
app.include_router(auth.router, prefix="/api/v1")
app.include_router(accesos.admin, prefix="/api/v1")
app.include_router(admin_tarifas.router, prefix="/api/v1")
app.include_router(admin_cupos.router, prefix="/api/v1")
app.include_router(accesos.consultas, prefix="/api/v1")
app.include_router(consultas.router, prefix="/api/v1")
app.include_router(carril.router, prefix="/api/v1")
app.include_router(cobros.router, prefix="/api/v1")
app.include_router(carril.demo)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
