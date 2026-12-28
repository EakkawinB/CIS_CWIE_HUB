"""GET /statistics/overview is the admin dashboard's data, not public data."""

from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.database import get_db
from app.main import app
from app.routers import statistics

URL = "/statistics/overview"


@pytest.fixture
def client(monkeypatch):
    query = MagicMock()
    query.filter.return_value = query
    query.join.return_value = query
    query.scalar.return_value = 0
    session = MagicMock()
    session.query.return_value = query

    monkeypatch.setattr(statistics, "current_academic_year", lambda db: None)
    app.dependency_overrides[get_db] = lambda: session
    yield TestClient(app)
    app.dependency_overrides.pop(get_db, None)


def get_as(client, role):
    token = create_access_token("1", f"{role}@kmutnb.ac.th", role)
    return client.get(URL, headers={"Authorization": f"Bearer {token}"})


def test_a_visitor_without_a_token_is_refused(client):
    assert client.get(URL).status_code == 401


@pytest.mark.parametrize("role", ["student", "advisor", "mentor", "staff"])
def test_other_roles_are_refused(client, role):
    assert get_as(client, role).status_code == 403


def test_the_admin_gets_the_counts(client):
    response = get_as(client, "admin")

    assert response.status_code == 200
    assert response.json() == {
        "total_students": 0,
        "total_advisors": 0,
        "total_companies": 0,
        "completion_rate": 0,
    }
