from fastapi.testclient import TestClient


def test_health_endpoint_returns_healthy(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["database"] == "connected"
    assert payload["service"] == "PolicyFlow API"
    assert "X-Request-ID" in response.headers


def test_unknown_route_returns_consistent_error_envelope(client: TestClient) -> None:
    response = client.get("/api/v1/nonexistent-endpoint")

    assert response.status_code == 404
    payload = response.json()
    assert payload["success"] is False
    assert payload["error"]["code"] == "HTTP_404"
    assert isinstance(payload["error"]["message"], str)
    assert payload["error"]["request_id"] == response.headers["X-Request-ID"]


def test_openapi_docs_and_schema_available(client: TestClient) -> None:
    docs_response = client.get("/docs")
    schema_response = client.get("/api/v1/openapi.json")

    assert docs_response.status_code == 200
    assert schema_response.status_code == 200
    assert schema_response.json()["info"]["title"] == "PolicyFlow API"
