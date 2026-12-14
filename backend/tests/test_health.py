"""Real scaffold tests for the WO-01 backend (no persistence yet).

These run the actual FastAPI app through the real ASGI stack via the
starlette/FastAPI test client (httpx-backed). They prove the app imports,
serves, and that /healthz is honestly reported as not-ready before WO-04.
"""

from fastapi.testclient import TestClient

from app.main import app


def test_app_imports_and_has_healthz_route() -> None:
    """The app module imports and registers the scaffold healthz route."""
    paths = {route.path for route in app.routes}
    assert "/healthz" in paths


def test_healthz_reports_not_ready_before_persistence() -> None:
    """WO-01 contract: alive but NOT ready (persistence is WO-04)."""
    with TestClient(app) as client:
        response = client.get("/healthz")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "not_ready"
    assert "WO-04" in body["detail"]


def test_healthz_returns_json_content_type() -> None:
    with TestClient(app) as client:
        response = client.get("/healthz")
    assert response.headers["content-type"].startswith("application/json")
