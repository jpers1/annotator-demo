"""FastAPI application scaffold (WO-01).

Scope: this is the *scaffold* only. Persistence (SQLite storage, upload,
document endpoints) arrives in WO-04 per work-orders/01-foundation.md.

``/healthz`` is deliberately PROVISIONAL here: the API process is alive, but
there is no storage yet, so the endpoint reports ``503 not_ready`` instead of
claiming readiness. WO-04 replaces this handler with the real readiness check
required by docs/API.md (DB accessible + expected schema).
"""

from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI(
    title="annotator backend",
    version="0.1.0",
    description="P0 annotation backend (scaffold; persistence lands in WO-04).",
)


@app.get("/healthz")
def healthz() -> JSONResponse:
    """Provisional scaffold health check (WO-01).

    Returns 503 ``not_ready`` because no persistence exists yet. The final
    behavior (200 ``ok`` with DB access verified, 503 otherwise) is specified
    in docs/API.md and implemented in WO-04.
    """
    return JSONResponse(
        status_code=503,
        content={
            "status": "not_ready",
            "detail": "persistence not implemented yet (WO-04); API scaffold is alive",
        },
    )
